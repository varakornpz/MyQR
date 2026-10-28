import { describe, it, expect } from 'vitest';
import { newVisitor, readVisitor, visitorCookieOptions } from '../src/lib/visitor';
const secret = 'a'.repeat(64);
describe('anonymous visitor cookie integrity', () => {
  it('accepts a server-generated identity', () => { const visitor = newVisitor(secret); expect(readVisitor(visitor.cookie, secret)).toBe(visitor.id); });
  it('rejects a modified identity or signature', () => { const visitor = newVisitor(secret); expect(readVisitor(`00000000-0000-4000-8000-000000000000.${visitor.cookie.split('.')[1]}`, secret)).toBeNull(); expect(readVisitor(visitor.cookie.slice(0,-1)+'x',secret)).toBeNull(); });
  it('rejects signatures from another secret', () => { expect(readVisitor(newVisitor(secret).cookie,'b'.repeat(64))).toBeNull(); });
  it('rejects appended cookie components and scopes cookies to public routes', () => { const visitor = newVisitor(secret); expect(readVisitor(visitor.cookie+'.extra',secret)).toBeNull(); expect(visitorCookieOptions()).toMatchObject({ path: '/public', httpOnly: true, sameSite: 'lax' }); });
  it('handles absent and malformed cookies without throwing', () => { for(const value of [undefined,'','bad','a.b','0'.repeat(1000)]) expect(readVisitor(value,secret)).toBeNull(); });
});
