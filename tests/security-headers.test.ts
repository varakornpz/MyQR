import { beforeEach, describe, expect, it, vi } from 'vitest';
import { requestSecurityHeaders, securityPolicy, isPublicRoute } from '../src/lib/security-headers';
beforeEach(() => { vi.stubEnv('NODE_ENV','test'); vi.stubEnv('S3_ENDPOINT','https://media.example.test'); vi.stubEnv('R2_ACCOUNT_ID','b'.repeat(32)); });
describe('public security headers', () => {
  it('classifies only the canonical public namespace', () => {
    expect(isPublicRoute('/public/api/a/media')).toBe(true);
    for (const path of ['/api/settings','/publicity','/public-api/settings','/settings']) expect(isPublicRoute(path)).toBe(false);
  });
  it('replaces supplied nonce/CSP and strips edge identity from public requests only', () => {
    const original = new Headers({ 'x-nonce': 'attacker', 'content-security-policy': "script-src * 'unsafe-inline'", 'cf-access-jwt-assertion': 'creator-token', 'cf-access-authenticated-user-email': 'owner@example.test' });
    const clean = requestSecurityHeaders(original, 'fresh-server-nonce', true);
    expect(clean.get('x-nonce')).toBe('fresh-server-nonce'); expect(clean.get('content-security-policy')).not.toContain('attacker');
    expect(clean.has('cf-access-jwt-assertion')).toBe(false); expect(clean.has('cf-access-authenticated-user-email')).toBe(false);
    expect(requestSecurityHeaders(original,'other-nonce',false).get('cf-access-jwt-assertion')).toBe('creator-token');
  });
  it('disallows inline/eval scripts in production and keeps R2 out of the public connect policy', () => {
    const csp = securityPolicy('test-nonce',true,false);
    const scripts = csp.split(';').find(v => v.trim().startsWith('script-src '))!;
    expect(scripts).toContain("'nonce-test-nonce'"); expect(scripts).toContain("'strict-dynamic'");
    expect(scripts).not.toContain('unsafe-inline'); expect(scripts).not.toContain('unsafe-eval');
    expect(csp).not.toContain('r2.cloudflarestorage.com'); expect(securityPolicy('nonce',false,false)).toContain('r2.cloudflarestorage.com');
  });
});
