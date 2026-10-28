import { afterEach, describe, expect, it, vi } from 'vitest';
import { copyQrPng } from '../src/lib/qr-clipboard';
class Item {
  constructor(public data: Record<string, Promise<Blob>>) {}
}
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
function clipboard() {
  const write = vi.fn(async (items: Item[]) => { await items[0].data['image/png']; });
  vi.stubGlobal('navigator', { clipboard: { write } });
  vi.stubGlobal('ClipboardItem', Item);
  return write;
}
describe('QR image clipboard', () => {
  it('copies the authenticated PNG blob rather than the public link', async () => {
    const write = clipboard();
    const fetch = vi.fn().mockResolvedValue(new Response(new Blob(['png bytes'], { type: 'image/png' })));
    vi.stubGlobal('fetch', fetch);
    await copyQrPng('owned-qr');
    expect(fetch.mock.calls[0][0]).toBe('/api/qr/owned-qr/download');
    const item = write.mock.calls[0][0][0];
    expect(Object.keys(item.data)).toEqual(['image/png']);
    expect((await item.data['image/png']).type).toBe('image/png');
  });
  it('does not copy an authentication page or API error as an image', async () => {
    clipboard(); vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<html>login</html>', { headers: { 'Content-Type': 'text/html' } })));
    await expect(copyQrPng('owned-qr')).rejects.toThrow('Could not load');
  });
  it('provides a fallback when image copying is unavailable', async () => {
    vi.stubGlobal('navigator', {}); vi.stubGlobal('ClipboardItem', undefined);
    await expect(copyQrPng('owned-qr')).rejects.toThrow('Download PNG instead');
  });
  it('does not leave an unresolved clipboard permission request busy forever', async () => {
    vi.useFakeTimers(); clipboard();
    vi.stubGlobal('navigator', { clipboard: { write: () => new Promise(() => {}) } });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(new Blob(['png'], { type: 'image/png' }))));
    const pending = expect(copyQrPng('owned-qr')).rejects.toThrow('Clipboard timed out');
    await vi.advanceTimersByTimeAsync(15000); await pending;
  });
});
