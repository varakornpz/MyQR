import { describe, it, expect } from 'vitest';
import { safeDestination, signedTtl, isAvailable } from '../src/lib/policy';

describe('QR access policy', () => {
  it('rejects executable URLs and embedded credentials', () => {
    for (const input of ['javascript:alert(1)', 'data:text/html,hello', 'file:///etc/passwd', 'https://user:pass@example.com']) {
      expect(() => safeDestination(input)).toThrow();
    }
    expect(safeDestination('https://example.com/a?q=ไทย')).toMatch(/^https:\/\/example.com/);
  });
  it('never issues a media token past the QR deadline', () => {
    const now = 1_700_000_000_000;
    expect(signedTtl(new Date(now + 30_500), 900, now)).toBe(30);
    expect(signedTtl(new Date(now + 90 * 86400_000), 900, now)).toBe(900);
    expect(signedTtl(new Date(now - 1), 900, now)).toBe(0);
  });
  it('blocks disabled and expired QR codes including the exact deadline', () => {
    const now = new Date();
    expect(isAvailable({ enabled: false, expiresAt: new Date(+now + 1000) }, now)).toBe(false);
    expect(isAvailable({ enabled: true, expiresAt: now }, now)).toBe(false);
    expect(isAvailable({ enabled: true, expiresAt: new Date(+now + 1000) }, now)).toBe(true);
  });
});
