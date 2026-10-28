import { describe, expect, it } from 'vitest';
import { qrStatus } from '../src/lib/qr-status';
const now = new Date('2026-10-29T00:00:00Z');
const base = { enabled: true, expiresAt: new Date(+now + 10000), kind: 'VIDEO' };
describe('creator-visible QR status', () => {
  it('does not label missing or incomplete media as active', () => {
    expect(qrStatus(base, now)).toBe('Pending');
    expect(qrStatus({ ...base, asset: { status: 'PROCESSING' } }, now)).toBe('Processing');
    expect(qrStatus({ ...base, asset: { status: 'FAILED' } }, now)).toBe('Failed');
    expect(qrStatus({ ...base, asset: { status: 'READY' } }, now)).toBe('Active');
    expect(qrStatus({ ...base, kind: 'LINK' }, now)).toBe('Active');
  });
  it('shows paused or expired access even while a transfer is processing', () => {
    expect(qrStatus({ ...base, enabled: false, asset: { status: 'PROCESSING' } }, now)).toBe('Paused');
    expect(qrStatus({ ...base, expiresAt: now, asset: { status: 'PROCESSING' } }, now)).toBe('Expired');
  });
});
