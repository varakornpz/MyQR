import { describe, it, expect, beforeAll } from 'vitest';
import { generateKeyPair, SignJWT } from 'jose';
import { verifyAccessToken } from '../src/lib/auth-token';

let keys: Awaited<ReturnType<typeof generateKeyPair>>;
const issuer = 'https://test-team.cloudflareaccess.com';
beforeAll(async () => { keys = await generateKeyPair('RS256'); });
function token({ aud = 'our-app', iss = issuer, expired = false, email = 'creator@example.com' } = {}) {
  return new SignJWT({ email }).setProtectedHeader({ alg: 'RS256' }).setSubject('user-one').setIssuer(iss).setAudience(aud).setIssuedAt().setExpirationTime(expired ? '0s' : '5m').sign(keys.privateKey);
}
describe('Access JWT validation with local test keys', () => {
  it('accepts a correctly signed user identity', async () => {
    const who = await verifyAccessToken(await token(), keys.publicKey, issuer, 'our-app');
    expect(who.email).toBe('creator@example.com');
    expect(who.subject).toBe(`${issuer}|user-one`);
  });
  it('rejects a different app audience', async () => { await expect(verifyAccessToken(await token({ aud: 'other-app' }), keys.publicKey, issuer, 'our-app')).rejects.toThrow(); });
  it('rejects a different issuer', async () => { await expect(verifyAccessToken(await token({ iss: 'https://evil.example' }), keys.publicKey, issuer, 'our-app')).rejects.toThrow(); });
  it('rejects expired credentials', async () => { await expect(verifyAccessToken(await token({ expired: true }), keys.publicKey, issuer, 'our-app')).rejects.toThrow(); });
  it('rejects an invalid signature', async () => {
    const forged = await generateKeyPair('RS256');
    await expect(verifyAccessToken(await token(), forged.publicKey, issuer, 'our-app')).rejects.toThrow();
  });
  it('rejects tokens without a user email', async () => { await expect(verifyAccessToken(await token({ email: '' }), keys.publicKey, issuer, 'our-app')).rejects.toThrow(); });
});
