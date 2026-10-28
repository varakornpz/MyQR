import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

const mocks = vi.hoisted(() => ({ find: vi.fn(), limit: vi.fn(), cookie: vi.fn(), settings: vi.fn() }));
vi.mock('@/lib/server/db', () => ({ db: () => ({ qrCode: { findUnique: mocks.find } }) }));
vi.mock('@/lib/server/rate-limit', () => ({ limit: mocks.limit, hash: (v: string) => `hash:${v}` }));
vi.mock('next/headers', () => ({ cookies: async () => ({ get: mocks.cookie }) }));
vi.mock('@/lib/server/app-settings', () => ({ getSettings: mocks.settings }));
vi.mock('@/lib/server/storage', () => ({ mediaUrl: vi.fn() }));
import { GET } from '../src/app/public/api/[slug]/media/route';
import PublicQr from '../src/app/public/[slug]/page';
const slug = 'a'.repeat(24);
function request(headers: Record<string,string> = {}) { return new Request(`http://localhost:3000/public/api/${slug}/media`, { headers }); }
const context = { params: Promise.resolve({ slug }) };
beforeEach(() => {
  vi.clearAllMocks(); vi.stubEnv('NODE_ENV','test'); vi.stubEnv('APP_URL','http://localhost:3000'); vi.stubEnv('PUBLIC_URL','http://localhost:3000');
  vi.stubEnv('VISITOR_SECRET','a'.repeat(64)); vi.stubEnv('S3_ENDPOINT','https://media.example.test'); vi.stubEnv('R2_ACCOUNT_ID','b'.repeat(32));
  mocks.find.mockResolvedValue({ id: 'private-id', slug, title: '<img src=x onerror="alert(1)">', kind: 'LINK', destination: 'https://example.com/', enabled: true, expiresAt: new Date(Date.now()+60000), ownerId: 'private-owner', asset: null });
  mocks.settings.mockResolvedValue({ mediaUrlTtlSeconds: 900 });
});
describe('public/admin boundary hardening', () => {
  it('returns only public content and treats forged visitor cookies as anonymous', async () => {
    mocks.cookie.mockReturnValue({ value: 'attacker-chosen-value' });
    const response = await GET(request(),context);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ kind: 'LINK', url: 'https://example.com/', contentType: null, ttl: null });
    expect(mocks.limit).toHaveBeenCalledWith('media:private-id:hash:anonymous',30);
  });
  it('does not create rate-limit rows for invalid capabilities and rejects cross-site refresh', async () => {
    expect((await GET(request(),{ params: Promise.resolve({ slug: 'invalid' }) })).status).toBe(404);
    expect(mocks.find).not.toHaveBeenCalled(); expect(mocks.limit).not.toHaveBeenCalled();
    expect((await GET(request({ origin: 'https://evil.example' }),context)).status).toBe(403);
    expect((await GET(request({ 'sec-fetch-site':'cross-site' }),context)).status).toBe(403);
  });
  it('rejects unsafe stored link URLs at the public output boundary', async () => {
    mocks.find.mockResolvedValue({ id:'x', kind:'LINK', destination:'javascript:alert(1)', enabled:true, expiresAt:new Date(Date.now()+60000) });
    expect((await GET(request(),context)).status).toBe(404);
  });
  it('renders an untrusted QR title as escaped text instead of markup', async () => {
    const html = renderToStaticMarkup(await PublicQr(context));
    expect(html).toContain('&lt;img'); expect(html).not.toMatch(/<img[^>]+onerror=/i); expect(html).not.toContain('private-owner');
  });
});
