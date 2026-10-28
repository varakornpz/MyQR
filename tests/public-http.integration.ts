import { strict as assert } from 'node:assert';
import { randomBytes, randomUUID } from 'node:crypto';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client';

// Use only in a disposable, network-isolated production-mode fixture.
if (process.env.RUN_PUBLIC_HTTP_FIXTURE !== 'true') throw new Error('Explicit disposable-fixture opt-in is required.');
const origin = process.env.FIXTURE_HTTP_ORIGIN ?? 'http://127.0.0.1:3000';
const database = new URL(process.env.DATABASE_URL!);
if (new URL(origin).hostname !== '127.0.0.1' || database.hostname !== '127.0.0.1') throw new Error('Only isolated loopback fixtures are supported.');
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: database.href }) });
const slug = randomBytes(18).toString('base64url');
const subject = `public-http-fixture-${randomUUID()}`;
const title = '<img src=x onerror="alert(1)">';
const request = (path: string, init?: RequestInit) => fetch(`${origin}${path}`, { redirect: 'manual', ...init });
let userId: string | undefined;
try {
  const user = await db.user.create({ data: { subject, email: 'private-owner@example.test' } });
  userId = user.id;
  const qr = await db.qrCode.create({ data: { slug, ownerId: user.id, title, kind: 'LINK', destination: 'https://example.test/', expiresAt: new Date(Date.now() + 60_000) } });
  const page = await request(`/public/${slug}`, { headers: { 'x-nonce': 'untrusted', 'content-security-policy': "script-src * 'unsafe-inline'", 'cf-access-authenticated-user-email': 'varakorn2324@gmail.com' } });
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.match(html, /&lt;img/); assert.doesNotMatch(html, /<img[^>]+onerror=/i);
  assert.ok(!html.includes(user.email) && !html.includes(user.id));
  const csp = page.headers.get('content-security-policy')!;
  const scriptPolicy = csp.split(';').find(v => v.trim().startsWith('script-src '))!;
  const nonce = /'nonce-([^']+)'/.exec(scriptPolicy)![1];
  assert.notEqual(nonce, 'untrusted'); assert.ok(!scriptPolicy.includes('unsafe-inline') && !scriptPolicy.includes('unsafe-eval'));
  const scriptTags = [...html.matchAll(/<script\b[^>]*>/g)];
  assert.ok(scriptTags.length > 0);
  for (const [tag] of scriptTags) assert.ok(tag.includes(`nonce="${nonce}"`), `Script missing the response nonce: ${tag}`);
  const nextPage = await request(`/public/${slug}`);
  assert.notEqual(nextPage.headers.get('content-security-policy'), csp);
  assert.match(page.headers.get('cache-control')!, /private.*no-store/);
  const setCookie = page.headers.get('set-cookie')!;
  for (const flag of ['Path=/public', 'HttpOnly', 'Secure', 'SameSite=lax']) assert.ok(setCookie.includes(flag), flag);
  const cookie = setCookie.split(';')[0];
  console.log('PASS: escaped public HTML, no owner disclosure, fresh matching script nonces, private cache and scoped cookie');

  const options = { method: 'POST', headers: { origin: 'https://qr.example.test', cookie } };
  const opened = await request(`/public/api/${slug}/open`, options);
  assert.equal(opened.status, 200);
  assert.deepEqual(await opened.json(), { kind: 'LINK', url: 'https://example.test/', contentType: null, ttl: null });
  assert.equal((await request(`/public/api/${slug}/open`, options)).status, 200);
  assert.equal(await db.openEvent.count({ where: { qrId: qr.id } }), 1);
  assert.equal((await request(`/public/api/${slug}/media`, { headers: { cookie } })).status, 200);
  assert.equal(await db.openEvent.count({ where: { qrId: qr.id } }), 1);
  assert.equal((await request(`/public/api/${slug}/open`, { method: 'POST', headers: { origin: 'https://evil.example' } })).status, 403);
  assert.equal((await request(`/public/api/${slug}/media`, { headers: { origin: 'https://evil.example' } })).status, 403);
  const rateRows = await db.rateLimit.count();
  assert.equal((await request('/public/api/invalid/media')).status, 404);
  assert.equal((await request(`/public/api/${'z'.repeat(24)}/media`)).status, 404);
  assert.equal(await db.rateLimit.count(), rateRows);
  console.log('PASS: public JSON, deduplicated opens, refresh without extra opens, cross-origin rejection and no invalid-slug rate rows');

  for (const [path, method] of [['/api/me', 'GET'], ['/api/settings', 'GET'], ['/api/qr', 'POST'], ['/api/uploads', 'POST']]) {
    assert.equal((await request(path, { method, headers: { origin: 'https://qr.example.test', 'cf-access-authenticated-user-email': 'varakorn2324@gmail.com' } })).status, 401, path);
  }
  assert.equal((await request(`/api/public/${slug}/media`)).status, 404);
  assert.equal((await request('/public/api/settings')).status, 404);
  const legacy = await request(`/q/${slug}`);
  assert.equal(legacy.status, 308); assert.equal(legacy.headers.get('location'), `/public/${slug}`);
  await db.qrCode.update({ where: { id: qr.id }, data: { enabled: false } });
  assert.equal((await request(`/public/api/${slug}/media`)).status, 410);
  console.log('PASS: protected APIs reject forged email/missing JWT in production, removed old API, legacy redirect and paused QR');
} finally {
  if (userId) {
    await db.qrCode.deleteMany({ where: { ownerId: userId } });
    await db.user.delete({ where: { id: userId } });
  }
  await db.$disconnect();
}
