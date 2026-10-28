import { jwtVerify, type JWTVerifyGetKey } from 'jose';

// Pure verifier allows negative tests with locally generated keys; production supplies Cloudflare JWKS.
export async function verifyAccessToken(token: string, key: JWTVerifyGetKey | CryptoKey | Uint8Array, issuer: string, audience: string) {
  const { payload } = await jwtVerify(token, key as JWTVerifyGetKey, {
    issuer, audience, algorithms: ['RS256'], requiredClaims: ['exp', 'iat', 'sub', 'email'],
  });
  if (typeof payload.email !== 'string' || !payload.email.includes('@') || typeof payload.sub !== 'string' || !payload.sub) {
    throw new Error('Invalid user identity');
  }
  return { subject: `${issuer}|${payload.sub}`, email: payload.email };
}
