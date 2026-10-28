import { config } from 'dotenv';
import { randomUUID, createHash } from 'node:crypto';
import { describe, it, expect, vi } from 'vitest';
import { S3Client, HeadObjectCommand, DeleteObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import { PrismaClient } from '../src/generated/prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
config({ path: '.env.local', quiet: true });
describe.skipIf(process.env.RUN_STORAGE_INTEGRATION !== 'true')('durable hybrid transfers (real local PostgreSQL + S3)', () => {
  it('freezes uploads, claims once, recovers expired leases, verifies checksums and retries cleanup safely', async () => {
    for (const key of ['DATABASE_URL', 'R2_ENDPOINT', 'S3_ENDPOINT']) if (!['localhost','127.0.0.1'].includes(new URL(process.env[key]!).hostname)) throw new Error('Local fixtures only');
    const { prepareUpload, queueTransfer, claimTransfer, processTransfer } = await import('../src/lib/transfers');
    const { stagingStorage, stagingBucket, mediaStorage, mediaBucket, mediaUrl } = await import('../src/lib/storage-io');
    const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
    const source = stagingStorage(); const target = mediaStorage();
    const owner = await db.user.create({ data: { subject: `transfer-test:${randomUUID()}`, email: 'transfer-test@example.com' } });
    const bytes = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aXioAAAAASUVORK5CYII=', 'base64');
    const id = randomUUID();
    const asset = await db.asset.create({ data: { ownerId: owner.id, uploadKey: `uploads/test/${id}.png`, objectKey: `media/test/${id}.png`, size: bytes.length, filename: 'test.png', contentType: 'image/png', uploadStore: 'R2' } });
    let frozenKey = '';
    try {
      const url = await prepareUpload(asset.uploadKey, asset.contentType, bytes.length);
      const preflight = await fetch(url, { method: 'OPTIONS', headers: { origin: process.env.APP_URL!, 'access-control-request-method': 'PUT', 'access-control-request-headers': 'content-type' } });
      expect(preflight.ok).toBe(true);
      expect((await fetch(url, { method: 'PUT', headers: { 'content-type': asset.contentType }, body: Buffer.alloc(bytes.length) })).ok).toBe(true);
      await expect(queueTransfer(db, asset)).rejects.toThrow('File contents');
      expect(await db.assetTransfer.count({ where: { assetId: asset.id } })).toBe(0);
      await fetch(url, { method: 'PUT', headers: { 'content-type': asset.contentType }, body: bytes });
      await Promise.all([queueTransfer(db, asset), queueTransfer(db, asset)]);
      const queued = await db.assetTransfer.findUniqueOrThrow({ where: { assetId: asset.id } }); frozenKey = queued.sourceKey;
      expect(await db.assetTransfer.count({ where: { assetId: asset.id } })).toBe(1);
      // Replay cannot modify the frozen version used by retries.
      await fetch(url, { method: 'PUT', headers: { 'content-type': asset.contentType }, body: Buffer.alloc(bytes.length) });
      const claims = await Promise.all([claimTransfer(db), claimTransfer(db)]);
      expect(claims.filter(Boolean)).toHaveLength(1);
      const first = claims.find(Boolean)!;
      await db.assetTransfer.update({ where: { assetId: asset.id }, data: { leaseUntil: new Date(Date.now() - 1000) } });
      const reclaimed = await claimTransfer(db);
      expect(reclaimed?.assetId).toBe(asset.id); expect(reclaimed?.leaseToken).not.toBe(first.leaseToken);
      // Deliberately fail source precondition: original is kept and retry is durable.
      expect(await processTransfer(db, { ...reclaimed!, sourceETag: '"wrong-etag"' })).toBe(false);
      expect((await db.asset.findUniqueOrThrow({ where: { id: asset.id } })).status).toBe('PROCESSING');
      expect((await source.send(new HeadObjectCommand({ Bucket: stagingBucket(), Key: frozenKey }))).ContentLength).toBe(bytes.length);
      await db.assetTransfer.update({ where: { assetId: asset.id }, data: { availableAt: new Date() } });
      const next = (await claimTransfer(db))!;
      // Simulate R2 delete failure after publication. READY must survive, cleanup must retry.
      const original = S3Client.prototype.send;
      const spy = vi.spyOn(S3Client.prototype, 'send').mockImplementation(function(this: S3Client, command: any, ...args: any[]): any {
        if (command instanceof DeleteObjectCommand && command.input.Bucket === stagingBucket() && command.input.Key === frozenKey) return Promise.reject(new Error('simulated cleanup outage'));
        return (original as any).call(this, command, ...args);
      });
      try { expect(await processTransfer(db, next)).toBe(false); } finally { spy.mockRestore(); }
      const ready = await db.asset.findUniqueOrThrow({ where: { id: asset.id } });
      expect(ready.status).toBe('READY'); expect(ready.sha256).toBe(createHash('sha256').update(bytes).digest('hex'));
      expect((await db.assetTransfer.findUniqueOrThrow({ where: { assetId: asset.id } })).state).toBe('QUEUED');
      // Exhausted cleanup can be manually requeued without changing READY or
      // recopying already-published media.
      await db.assetTransfer.update({ where: { assetId: asset.id }, data: { state: 'FAILED', attempts: 8 } });
      await queueTransfer(db, ready);
      const retryCleanup = await db.assetTransfer.findUniqueOrThrow({ where: { assetId: asset.id } });
      expect(retryCleanup.state).toBe('QUEUED'); expect(retryCleanup.attempts).toBe(0);
      expect((await db.asset.findUniqueOrThrow({ where: { id: asset.id } })).status).toBe('READY');
      expect(await processTransfer(db, (await claimTransfer(db))!)).toBe(true);
      expect((await db.assetTransfer.findUniqueOrThrow({ where: { assetId: asset.id } })).state).toBe('DONE');
      await expect(source.send(new HeadObjectCommand({ Bucket: stagingBucket(), Key: frozenKey }))).rejects.toMatchObject({ $metadata: { httpStatusCode: 404 } });
      expect((await fetch(`${process.env.S3_ENDPOINT}/${mediaBucket()}/${asset.objectKey}`)).status).toBe(403);
      const signed = await mediaUrl(asset.objectKey, 60);
      expect(Buffer.from(await (await fetch(signed)).arrayBuffer())).toEqual(bytes);
      const range = await fetch(signed, { headers: { range: 'bytes=0-7' } }); expect(range.status).toBe(206);
      expect(Buffer.from(await range.arrayBuffer())).toEqual(bytes.subarray(0,8));
      const expired = await mediaUrl(asset.objectKey, 1); await new Promise(resolve => setTimeout(resolve, 2200));
      expect((await fetch(expired)).status).toBe(403);
      const tampered = new URL(signed); tampered.searchParams.set('X-Amz-Expires','999'); expect((await fetch(tampered)).status).toBe(403);
    } finally {
      for (const Key of [asset.uploadKey, frozenKey].filter(Boolean)) await source.send(new DeleteObjectCommand({ Bucket: stagingBucket(), Key }));
      await target.send(new DeleteObjectCommand({ Bucket: mediaBucket(), Key: asset.objectKey }));
      await db.asset.delete({ where: { id: asset.id } }); await db.user.delete({ where: { id: owner.id } });
      source.destroy(); target.destroy(); await db.$disconnect();
    }
  }, 90000);
});
