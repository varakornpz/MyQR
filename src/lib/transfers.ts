import { createHash, randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import { PutObjectCommand, HeadObjectCommand, GetObjectCommand, CopyObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { fileTypeFromBuffer } from 'file-type';
import type { Asset, AssetTransfer, PrismaClient } from '../generated/prisma/client';
import { mediaStorage, mediaBucket, stagingStorage, stagingBucket } from './storage-io';
import { HttpError } from './errors';

const MAX_ATTEMPTS = 8;
export async function prepareUpload(key: string, contentType: string, size: number) {
  const client = stagingStorage();
  try { return await getSignedUrl(client, new PutObjectCommand({ Bucket: stagingBucket(), Key: key, ContentType: contentType, ContentLength: size }),
    { expiresIn: 300, signableHeaders: new Set(['content-type', 'content-length']) }); }
  finally { client.destroy(); }
}

export async function queueTransfer(db: PrismaClient, asset: Asset) {
  // Retry uses the previously frozen object, never the replayable upload key.
  const existing = await db.assetTransfer.findUnique({ where: { assetId: asset.id } });
  if (existing) {
    if (existing.state === 'FAILED') await db.$transaction(async tx => {
      const retry = await tx.assetTransfer.updateMany({ where: { assetId: asset.id, state: 'FAILED' }, data: { state: 'QUEUED', attempts: 0, availableAt: new Date(), lastError: null } });
      if (retry.count && asset.status !== 'READY') await tx.asset.update({ where: { id: asset.id }, data: { status: 'PROCESSING' } });
    });
    return;
  }
  if (Date.now() - asset.createdAt.getTime() > 3600_000) throw new HttpError(410, 'Upload expired. Choose the file again.');
  const s3 = stagingStorage();
  const Bucket = stagingBucket();
  const sourceKey = `sealed/${asset.id}/${randomUUID()}`;
  let keep = false;
  try {
    const head = await s3.send(new HeadObjectCommand({ Bucket, Key: asset.uploadKey }));
    if (head.ContentLength !== asset.size || head.ContentType !== asset.contentType || !head.ETag) throw new HttpError(400, 'File type or size does not match.');
    const sample = await s3.send(new GetObjectCommand({ Bucket, Key: asset.uploadKey, Range: 'bytes=0-8191', IfMatch: head.ETag }));
    const type = await fileTypeFromBuffer(await sample.Body!.transformToByteArray());
    if (type?.mime !== asset.contentType) throw new HttpError(400, 'File contents do not match the declared type.');
    // Freeze the validated version before enqueueing. A replayed PUT cannot alter it.
    await s3.send(new CopyObjectCommand({ Bucket, Key: sourceKey, CopySource: `${Bucket}/${asset.uploadKey}`, CopySourceIfMatch: head.ETag,
      MetadataDirective: 'REPLACE', ContentType: asset.contentType, CacheControl: 'private, no-store' }));
    const frozen = await s3.send(new HeadObjectCommand({ Bucket, Key: sourceKey }));
    if (!frozen.ETag || frozen.ContentLength !== asset.size) throw new Error('Frozen object mismatch');
    keep = await db.$transaction(async tx => {
      const claim = await tx.asset.updateMany({ where: { id: asset.id, status: 'PENDING' }, data: { status: 'PROCESSING' } });
      if (!claim.count) return false;
      await tx.assetTransfer.create({ data: { assetId: asset.id, sourceKey, sourceETag: frozen.ETag! } });
      return true;
    });
  } finally {
    if (!keep) await s3.send(new DeleteObjectCommand({ Bucket, Key: sourceKey })).catch(() => {});
    s3.destroy();
  }
}

// One atomic claim; no DB transaction remains open during network/file I/O.
export async function claimTransfer(db: PrismaClient) {
  const token = randomUUID();
  const rows = await db.$queryRaw<AssetTransfer[]>`
    UPDATE "AssetTransfer" AS job SET "state" = 'RUNNING', "attempts" = job."attempts" + 1,
      "leaseToken" = ${token}::uuid, "leaseUntil" = NOW() + INTERVAL '2 minutes', "updatedAt" = NOW()
    FROM (SELECT "assetId" FROM "AssetTransfer"
      WHERE ("state" = 'QUEUED' AND "availableAt" <= NOW()) OR ("state" = 'RUNNING' AND "leaseUntil" < NOW())
      ORDER BY "availableAt" FOR UPDATE SKIP LOCKED LIMIT 1) AS candidate
    WHERE job."assetId" = candidate."assetId" RETURNING job.*`;
  return rows[0] ?? null;
}

export async function processTransfer(db: PrismaClient, job: AssetTransfer) {
  const controller = new AbortController();
  const signal = controller.signal;
  let heartbeatBusy = false;
  const timer = setInterval(async () => {
    if (heartbeatBusy) return;
    heartbeatBusy = true;
    try {
      const renewed = await db.assetTransfer.updateMany({ where: { assetId: job.assetId, state: 'RUNNING', leaseToken: job.leaseToken }, data: { leaseUntil: new Date(Date.now() + 120000) } });
      if (!renewed.count) controller.abort();
    } catch { controller.abort(); }
    finally { heartbeatBusy = false; }
  }, 15000);
  const timeout = setTimeout(() => controller.abort(), 30 * 60 * 1000);
  const source = stagingStorage(); const target = mediaStorage();
  const tempKey = `transfers/${job.assetId}/${job.leaseToken}`;
  const owned = { assetId: job.assetId, state: 'RUNNING' as const, leaseToken: job.leaseToken };
  try {
    if (job.attempts > MAX_ATTEMPTS) throw new Error('Retry limit');
    const asset = await db.asset.findUniqueOrThrow({ where: { id: job.assetId } });
    if (asset.status !== 'READY') {
      const response = await source.send(new GetObjectCommand({ Bucket: stagingBucket(), Key: job.sourceKey, IfMatch: job.sourceETag }), { abortSignal: signal });
      if (response.ContentLength !== asset.size || response.ContentType !== asset.contentType || !response.Body) throw new Error('Source mismatch');
      const hash = createHash('sha256'); let size = 0;
      const input = response.Body as Readable;
      const stream = Readable.from((async function* () {
        for await (const chunk of input) {
          const bytes = Buffer.from(chunk); size += bytes.length;
          if (size > asset.size) throw new Error('Source size mismatch');
          hash.update(bytes); yield bytes;
        }
        if (size !== asset.size) throw new Error('Incomplete source');
      })());
      try {
        await target.send(new PutObjectCommand({ Bucket: mediaBucket(), Key: tempKey, Body: stream, ContentLength: asset.size,
          ContentType: asset.contentType, CacheControl: 'private, no-store', ContentDisposition: 'inline' }), { abortSignal: signal });
      } finally { stream.destroy(); input.destroy(); }
      const sha256 = hash.digest('hex');
      // Read back from SeaweedFS: do not treat ETags as cross-provider checksums.
      const saved = await target.send(new GetObjectCommand({ Bucket: mediaBucket(), Key: tempKey }), { abortSignal: signal });
      if (saved.ContentLength !== asset.size || !saved.Body || !saved.ETag) throw new Error('Destination size mismatch');
      const verified = createHash('sha256'); let checked = 0;
      for await (const chunk of saved.Body as Readable) { checked += chunk.length; verified.update(chunk); }
      if (checked !== asset.size || verified.digest('hex') !== sha256) throw new Error('Destination checksum mismatch');
      if (signal.aborted) throw new Error('Lease lost');
      const lease = await db.assetTransfer.count({ where: { ...owned, leaseUntil: { gt: new Date() } } });
      if (!lease) throw new Error('Lease lost');
      await target.send(new CopyObjectCommand({ Bucket: mediaBucket(), Key: asset.objectKey, CopySource: `${mediaBucket()}/${tempKey}`,
        CopySourceIfMatch: saved.ETag, MetadataDirective: 'REPLACE', ContentType: asset.contentType, CacheControl: 'private, no-store', ContentDisposition: 'inline' }), { abortSignal: signal });
      await db.$transaction(async tx => {
        const fence = await tx.assetTransfer.updateMany({ where: { ...owned, leaseUntil: { gt: new Date() } }, data: { leaseUntil: new Date(Date.now() + 120000) } });
        if (!fence.count) throw new Error('Lease lost');
        await tx.asset.update({ where: { id: asset.id }, data: { status: 'READY', sha256 } });
      });
    }
    // READY is durable before either source key is deleted. A cleanup failure is
    // retried independently without invalidating the published media.
    await source.send(new DeleteObjectCommand({ Bucket: stagingBucket(), Key: job.sourceKey }), { abortSignal: signal });
    await source.send(new DeleteObjectCommand({ Bucket: stagingBucket(), Key: asset.uploadKey }), { abortSignal: signal });
    await db.assetTransfer.updateMany({ where: owned, data: { state: 'DONE', leaseToken: null, leaseUntil: null, lastError: null } });
    return true;
  } catch {
    const failed = job.attempts >= MAX_ATTEMPTS;
    await db.$transaction(async tx => {
      const updated = await tx.assetTransfer.updateMany({ where: owned, data: { state: failed ? 'FAILED' : 'QUEUED', leaseToken: null, leaseUntil: null,
        availableAt: new Date(Date.now() + Math.min(3600, 5 * 2 ** Math.min(job.attempts, 10)) * 1000), lastError: failed ? 'Transfer needs attention. Retry or upload again.' : 'Transfer interrupted. Retrying automatically.' } });
      if (updated.count && failed) await tx.asset.updateMany({ where: { id: job.assetId, status: { not: 'READY' } }, data: { status: 'FAILED' } });
    });
    return false;
  } finally {
    clearInterval(timer); clearTimeout(timeout);
    await target.send(new DeleteObjectCommand({ Bucket: mediaBucket(), Key: tempKey }), { abortSignal: AbortSignal.timeout(10000) }).catch(() => {});
    source.destroy(); target.destroy();
  }
}

export async function runTransferOnce(db: PrismaClient) {
  const job = await claimTransfer(db);
  if (!job) return false;
  const ok = await processTransfer(db, job);
  console.log(`Transfer ${job.assetId}: ${ok ? 'complete' : 'retry or attention required'}`);
  return true;
}
