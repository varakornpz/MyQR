import { strict as assert } from 'node:assert';
import { randomBytes, randomUUID } from 'node:crypto';
import { PrismaClient } from '../src/generated/prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

if (process.env.RUN_LOCAL_INTEGRATION !== 'true') throw new Error('Run against the development test DB only: RUN_LOCAL_INTEGRATION=true bun run test:integration');
const origin = process.env.APP_URL ?? 'http://localhost:3000';
if (!['localhost', '127.0.0.1'].includes(new URL(origin).hostname)) throw new Error('Integration tests require a local origin');
const dbUrl = new URL(process.env.DATABASE_URL!);
if (!['localhost', '127.0.0.1'].includes(dbUrl.hostname)) throw new Error('Integration tests require a local DB');
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: dbUrl.href }) });
const testId = randomUUID();
const slug = () => randomBytes(18).toString('base64url');
const createdQr: string[] = [];
let otherId = '';
async function call(path: string, method = 'GET', value?: unknown, headers: Record<string, string> = {}) {
  return fetch(`${origin}${path}`, { method, headers: { origin, 'content-type': 'application/json', ...headers }, ...(value !== undefined ? { body: JSON.stringify(value) } : {}) });
}
try {
  assert.equal((await call('/api/me')).status, 200);
  console.log('PASS: development identity endpoint');
  assert.equal((await call('/api/settings', 'PATCH', { defaultValidityDays: 1 }, { 'cf-access-authenticated-user-email': 'varakorn2324@gmail.com' })).status, 403);
  console.log('PASS: non-owner cannot change app settings or spoof an email header');
  const create = await call('/api/qr', 'POST', { title: `Integration ${testId}`, kind: 'LINK', validDays: 1, destination: 'https://example.com/test' });
  assert.equal(create.status, 201, await create.clone().text());
  const qr = await create.json() as { id: string; slug: string };
  createdQr.push(qr.id);
  const persisted = await db.qrCode.findUniqueOrThrow({ where: { id: qr.id } });
  assert.equal(persisted.destination, 'https://example.com/test');
  console.log('PASS: create QR through API, persisted with owner in PostgreSQL');
  const first = await call(`/api/public/${qr.slug}/open`, 'POST');
  assert.equal(first.status, 200);
  const cookie = first.headers.get('set-cookie')!.split(';')[0];
  const calls = await Promise.all(Array.from({ length: 5 }, () => call(`/api/public/${qr.slug}/open`, 'POST', undefined, { cookie })));
  calls.forEach(r => assert.equal(r.status, 200));
  assert.equal(await db.openEvent.count({ where: { qrId: qr.id } }), 1);
  console.log('PASS: concurrent opens from the same visitor deduplicate in DB');
  assert.equal((await call(`/api/public/${qr.slug}/media`)).status, 200);
  assert.equal(await db.openEvent.count({ where: { qrId: qr.id } }), 1);
  console.log('PASS: refreshing media does not increase opens');
  const download = await call(`/api/qr/${qr.id}/download`);
  assert.equal(download.status, 200); assert.match(download.headers.get('content-type')!, /image\/png/);
  const bytes = new Uint8Array(await download.arrayBuffer());
  assert.deepEqual([...bytes.slice(0, 4)], [137, 80, 78, 71]);
  assert.match((await call(`/api/qr/${qr.id}/download?format=svg`)).headers.get('content-type')!, /svg/);
  console.log('PASS: downloadable PNG and SVG');
  assert.equal((await call('/api/qr', 'POST', { title: 'Blocked', kind: 'LINK', validDays: 1, destination: 'javascript:alert(1)' })).status, 400);
  assert.equal((await call('/api/qr', 'POST', { title: 'Blocked', kind: 'LINK', validDays: 1, destination: 'https://example.com' }, { origin: 'https://evil.example' })).status, 403);
  console.log('PASS: unsafe URL and cross-origin mutation blocked');
  const other = await db.user.create({ data: { subject: `integration:${testId}`, email: 'other@example.com' } });
  otherId = other.id;
  const otherQr = await db.qrCode.create({ data: { title: 'Other owner', slug: slug(), kind: 'LINK', destination: 'https://example.com', ownerId: other.id, expiresAt: new Date(Date.now() + 86400_000) } });
  createdQr.push(otherQr.id);
  assert.equal((await call(`/api/qr/${otherQr.id}`, 'PATCH', { enabled: false })).status, 404);
  assert.equal((await call(`/api/qr/${otherQr.id}/download`)).status, 404);
  console.log('PASS: cannot edit/download another creator’s QR');
  const asset = await db.asset.create({ data: { ownerId: other.id, uploadKey: `test/${testId}`, objectKey: `media/${testId}`, filename: 'test.png', contentType: 'image/png', size: 100, status: 'READY' } });
  assert.equal((await call(`/api/uploads/${asset.id}`)).status, 404);
  assert.equal((await call(`/api/uploads/${asset.id}/complete`, 'POST')).status, 404);
  console.log('PASS: transfer status and retries are isolated by creator');
  try {
    await assert.rejects(db.qrCode.create({ data: { title: 'Cross-owner', slug: slug(), kind: 'IMAGE', assetId: asset.id, ownerId: persisted.ownerId, expiresAt: new Date(Date.now() + 86400_000) } }));
  } finally { await db.asset.delete({ where: { id: asset.id } }); }
  console.log('PASS: composite foreign key rejects cross-owner assets at database level');
  await assert.rejects(db.qrCode.create({ data: { title: 'Bad content', slug: slug(), kind: 'IMAGE', ownerId: other.id, expiresAt: new Date() } }));
  console.log('PASS: database CHECK rejects media QR without an asset');
  const patched = await call(`/api/qr/${qr.id}`, 'PATCH', { enabled: false });
  assert.equal(patched.status, 200);
  assert.equal((await call(`/api/public/${qr.slug}/open`, 'POST', undefined, { cookie })).status, 410);
  assert.equal((await call(`/api/public/${qr.slug}/media`)).status, 410);
  await db.qrCode.update({ where: { id: qr.id }, data: { enabled: true, expiresAt: new Date(Date.now() - 1000) } });
  assert.equal((await call(`/api/public/${qr.slug}/open`, 'POST')).status, 410);
  console.log('PASS: disabled/expired QR cannot open or issue a fresh media URL');
  const constraints = await db.$queryRaw<{ name: string }[]>`SELECT conname AS name FROM pg_constraint WHERE connamespace = 'public'::regnamespace AND contype = 'c'`;
  assert(constraints.length >= 8);
  const role = await db.$queryRaw<{ rolsuper: boolean; rolcreatedb: boolean }[]>`SELECT rolsuper, rolcreatedb FROM pg_roles WHERE rolname = current_user`;
  assert.equal(role[0].rolsuper, false); assert.equal(role[0].rolcreatedb, false);
  console.log('PASS: integrity constraints installed; app role is not a superuser');
  console.log('All local integration checks passed. Media has a separate SeaweedFS suite; live Access is not tested here.');
} finally {
  await db.qrCode.deleteMany({ where: { id: { in: createdQr } } });
  if (otherId) await db.user.delete({ where: { id: otherId } });
  await db.$disconnect();
}
