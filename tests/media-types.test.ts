import { describe, expect, it } from 'vitest';
import { fileTypeFromBuffer } from 'file-type';
import { uploadMime, MIME_TYPES } from '../src/lib/policy';

describe('QuickTime upload metadata and content signatures', () => {
  it('accepts QuickTime and handles an absent mobile file-picker MIME', () => {
    expect(uploadMime({ type: 'video/quicktime', name: 'clip.mov' })).toBe('video/quicktime');
    expect(uploadMime({ type: '', name: 'CLIP.MOV' })).toBe('video/quicktime');
    expect(uploadMime({ type: 'application/octet-stream', name: 'clip.mov' })).toBe('video/quicktime');
    expect(MIME_TYPES['video/quicktime']).toEqual({ ext: 'mov', kind: 'VIDEO' });
  });
  it('does not accept arbitrary MIME types just because a filename ends with mov', () => {
    expect(uploadMime({ type: 'text/html', name: 'clip.mov' })).toBeNull();
    expect(uploadMime({ type: '', name: 'clip.mov.html' })).toBeNull();
    expect(uploadMime({ type: '__proto__', name: 'clip.mov' })).toBeNull();
  });
  it('recognizes a QuickTime ftyp signature but rejects renamed text', async () => {
    const header = Buffer.alloc(32);
    header.writeUInt32BE(20, 0); header.write('ftyp', 4); header.write('qt  ', 8); header.write('qt  ', 16);
    expect((await fileTypeFromBuffer(header))?.mime).toBe('video/quicktime');
    expect(await fileTypeFromBuffer(Buffer.from('<html>not a video</html>'))).toBeUndefined();
  });
});
