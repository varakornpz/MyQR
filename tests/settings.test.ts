import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ user: vi.fn(), write: vi.fn(), read: vi.fn() }));
vi.mock('@/lib/server/auth', () => ({ currentUser: mocks.user }));
vi.mock('@/lib/server/db', () => ({ db: () => ({ appSettings: { updateMany: mocks.write, findUniqueOrThrow: mocks.read } }) }));
vi.mock('@/lib/server/rate-limit', () => ({ limit: vi.fn() }));
import { PATCH, GET } from '../src/app/api/settings/route';

const data = { defaultValidityDays: 30, maxImageMb: 10, maxVideoMb: 250, mediaUrlTtlSeconds: 900, version: 1 };
function request(body = data) {
  return new Request('http://localhost:3000/api/settings', { method: 'PATCH', headers: { origin: 'http://localhost:3000', 'content-type': 'application/json' }, body: JSON.stringify(body) });
}
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv('APP_URL', 'http://localhost:3000'); vi.stubEnv('NODE_ENV', 'test');
  mocks.write.mockResolvedValue({ count: 1 }); mocks.read.mockResolvedValue({ ...data, version: 2 });
});
describe('owner-only settings API', () => {
  it('rejects a non-owner before any settings write', async () => {
    mocks.user.mockResolvedValue({ id: 'user', email: 'other@example.com' });
    expect((await PATCH(request())).status).toBe(403);
    expect(mocks.write).not.toHaveBeenCalled();
    expect((await GET()).status).toBe(403);
  });
  it('does not trust an admin email supplied by the client', async () => {
    mocks.user.mockResolvedValue({ id: 'user', email: 'other@example.com' });
    expect((await PATCH(request({ ...data, email: 'varakorn2324@gmail.com' } as typeof data))).status).toBe(403);
    expect(mocks.write).not.toHaveBeenCalled();
  });
  it('allows the verified owner and records the editor', async () => {
    mocks.user.mockResolvedValue({ id: 'owner-id', email: 'varakorn2324@gmail.com' });
    expect((await PATCH(request())).status).toBe(200);
    expect(mocks.write).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'app', version: 1 }, data: expect.objectContaining({ updatedById: 'owner-id', version: { increment: 1 } }) }));
  });
  it('rejects a lookalike owner email', async () => {
    mocks.user.mockResolvedValue({ id: 'user', email: 'varakorn2324@gmail.com.evil.example' });
    expect((await PATCH(request())).status).toBe(403);
  });
  it('prevents an older tab from overwriting newer settings', async () => {
    mocks.user.mockResolvedValue({ id: 'owner-id', email: 'varakorn2324@gmail.com' });
    mocks.write.mockResolvedValue({ count: 0 });
    expect((await PATCH(request())).status).toBe(409);
  });
  it('rejects out-of-range settings and cross-origin saves', async () => {
    mocks.user.mockResolvedValue({ id: 'owner-id', email: 'varakorn2324@gmail.com' });
    expect((await PATCH(request({ ...data, maxVideoMb: 10000 }))).status).toBe(400);
    const forged = request(); forged.headers.set('origin', 'https://evil.example');
    expect((await PATCH(forged)).status).toBe(403);
    expect(mocks.write).not.toHaveBeenCalled();
  });
});
