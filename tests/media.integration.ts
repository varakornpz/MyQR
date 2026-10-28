import { strict as assert } from 'node:assert';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile } from 'node:fs/promises';
import { PrismaClient } from '../src/generated/prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { S3Client, DeleteObjectCommand } from '@aws-sdk/client-s3';
if (process.env.RUN_LOCAL_INTEGRATION !== 'true') throw new Error('Set RUN_LOCAL_INTEGRATION=true');
for (const key of ['APP_URL', 'DATABASE_URL', 'S3_ENDPOINT']) if (!['localhost','127.0.0.1'].includes(new URL(process.env[key]!).hostname)) throw new Error('Local endpoints only');
const origin = process.env.APP_URL!;
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
const r2 = new S3Client({ endpoint: process.env.R2_ENDPOINT, region: 'auto', forcePathStyle: true, credentials: { accessKeyId: process.env.R2_ACCESS_KEY_ID!, secretAccessKey: process.env.R2_SECRET_ACCESS_KEY! } });
const s3 = new S3Client({ endpoint: process.env.S3_ENDPOINT, region: process.env.S3_REGION, forcePathStyle: true,
  credentials: { accessKeyId: process.env.S3_ACCESS_KEY_ID!, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY! } });
async function post(path: string, value?: unknown) {
  const response = await fetch(`${origin}${path}`, { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: value ? JSON.stringify(value) : undefined });
  assert(response.ok, await response.clone().text()); return response.json();
}
try {
  const fixtures = [
    { kind: 'IMAGE', contentType: 'image/png', filename: 'test.png', data: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aXioAAAAASUVORK5CYII=', 'base64') },
    { kind: 'VIDEO', contentType: 'video/webm', filename: 'test.webm', data: await readFile(new URL('./fixtures/flower.webm', import.meta.url)) },
    { kind: 'VIDEO', contentType: 'video/quicktime', filename: 'test.mov', data: await readFile(new URL('./fixtures/quicktime.mov', import.meta.url)) },
  ];
  for (const f of fixtures) {
    let assetId: string | undefined; let qrId: string | undefined;
    try {
      const prepared = await post('/api/uploads', { filename: f.filename, contentType: f.contentType, size: f.data.length }); assetId = prepared.assetId;
      assert((await fetch(prepared.uploadUrl, { method: 'PUT', headers: { 'content-type': f.contentType }, body: f.data })).ok);
      await post(`/api/uploads/${assetId}/complete`);
      assert.equal((await db.asset.findUniqueOrThrow({ where: { id: assetId } })).status, 'PROCESSING');
      const qr = await post('/api/qr', { title: `Media integration ${f.kind}`, kind: f.kind, validDays: 1, assetId }); qrId = qr.id;
      assert.equal((await fetch(`${origin}/public/api/${qr.slug}/media`)).status, 503);
      const worker = await promisify(execFile)('bun', ['scripts/transfer-worker.ts', '--once']);
      console.log(worker.stdout.trim());
      const ready = await db.asset.findUniqueOrThrow({ where: { id: assetId } });
      assert.equal(ready.status, 'READY'); assert.match(ready.sha256!, /^[a-f0-9]{64}$/);
      assert.equal((await db.assetTransfer.findUniqueOrThrow({ where: { assetId } })).state, 'DONE');
      const content = await post(`/public/api/${qr.slug}/open`);
      assert.equal(content.kind, f.kind);
      const response = await fetch(content.url);
      assert.equal(response.status, 200); assert.deepEqual(Buffer.from(await response.arrayBuffer()), f.data);
      const range = await fetch(content.url, { headers: { range: 'bytes=8-31' } });
      assert.equal(range.status, 206); assert.deepEqual(Buffer.from(await range.arrayBuffer()), f.data.subarray(8,32));
      const page = await fetch(`${origin}/public/${qr.slug}`);
      assert(page.headers.get('content-security-policy')?.includes(process.env.S3_ENDPOINT!));
      await db.qrCode.update({ where: { id: qrId }, data: { expiresAt: new Date(Date.now() - 1000) } });
      assert.equal((await fetch(`${origin}/public/api/${qr.slug}/media`)).status, 410);
      console.log(`PASS: ${f.kind} prepare → signed upload → validated finalize → QR → public media/range → expired QR blocked`);
    } finally {
      if (qrId) await db.qrCode.delete({ where: { id: qrId } });
      if (assetId) {
        const asset = await db.asset.findUniqueOrThrow({ where: { id: assetId } });
        await s3.send(new DeleteObjectCommand({ Bucket: process.env.S3_BUCKET, Key: asset.objectKey }));
        const job = await db.assetTransfer.findUnique({ where: { assetId } });
        for (const Key of [asset.uploadKey, ...(job ? [job.sourceKey] : [])]) await r2.send(new DeleteObjectCommand({ Bucket: process.env.R2_BUCKET, Key }));
        await db.asset.delete({ where: { id: assetId } });
      }
    }
  }
} finally { await db.$disconnect(); s3.destroy(); r2.destroy(); }
