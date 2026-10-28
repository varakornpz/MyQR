import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ find: vi.fn(), queue: vi.fn(), limit: vi.fn() }));
vi.mock('@/lib/server/auth', () => ({ currentUser: async () => ({ id: 'owner' }) }));
vi.mock('@/lib/server/db', () => ({ db: () => ({ asset: { findFirst: mocks.find } }) }));
vi.mock('@/lib/server/storage', () => ({ queueTransfer: mocks.queue }));
vi.mock('@/lib/server/rate-limit', () => ({ limit: mocks.limit }));
import { GET } from '../src/app/api/uploads/[id]/route';
import { POST } from '../src/app/api/uploads/[id]/complete/route';
const context = { params: Promise.resolve({ id: 'asset' }) };
beforeEach(() => {
  vi.clearAllMocks(); vi.stubEnv('APP_URL', 'http://localhost:3000'); vi.stubEnv('NODE_ENV', 'test');
  mocks.find.mockResolvedValue({ id: 'asset', status: 'READY', uploadStore: 'R2', objectKey: 'private/key', uploadKey: 'private/upload', transfer: { state: 'DONE', attempts: 1, updatedAt: new Date(), sourceKey: 'private/sealed' } });
});
describe('owner-only file lifecycle API', () => {
  it('exposes storage labels without object keys or internal job data', async () => {
    const response = await GET(new Request('http://localhost:3000/api/uploads/asset'), context);
    const value = await response.json();
    expect(value).toMatchObject({ id: 'asset', status: 'READY', r2: 'Cleanup confirmed', seaweedfs: 'Ready' });
    expect(JSON.stringify(value)).not.toContain('private/'); expect(value).not.toHaveProperty('transfer');
    expect(mocks.find.mock.calls[0][0].where).toEqual({ id: 'asset', ownerId: 'owner' });
  });
  it('does not expose another creator’s file', async () => {
    mocks.find.mockResolvedValue(null);
    expect((await GET(new Request('http://localhost:3000/api/uploads/asset'), context)).status).toBe(404);
  });
  it('can requeue failed cleanup without changing READY media to PROCESSING', async () => {
    mocks.find.mockResolvedValue({ id: 'asset', status: 'READY', uploadStore: 'R2', transfer: { state: 'FAILED' } });
    const response = await POST(new Request('http://localhost:3000/api/uploads/asset/complete', { method: 'POST', headers: { origin: 'http://localhost:3000' } }), context);
    expect(response.status).toBe(202); expect(await response.json()).toMatchObject({ status: 'READY' }); expect(mocks.queue).toHaveBeenCalledOnce();
    expect(mocks.find.mock.calls[0][0].where.ownerId).toBe('owner');
  });
  it('does not requeue a completed transfer', async () => {
    const response = await POST(new Request('http://localhost:3000/api/uploads/asset/complete', { method: 'POST', headers: { origin: 'http://localhost:3000' } }), context);
    expect(response.status).toBe(200); expect(mocks.queue).not.toHaveBeenCalled();
  });
});
