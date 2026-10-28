import 'server-only';
import { headers } from 'next/headers';
import { createRemoteJWKSet } from 'jose';
import { verifyAccessToken } from '@/lib/auth-token';
import { db } from './db';
import { HttpError } from './http';

let jwks: ReturnType<typeof createRemoteJWKSet> | undefined;
let cachedIssuer = '';

export async function identity() {
  if (process.env.NODE_ENV === 'development' && process.env.DEV_AUTH_ENABLED === 'true') {
    return { subject: 'local-development', email: process.env.DEV_USER_EMAIL || 'developer@example.com', development: true };
  }
  const token = (await headers()).get('cf-access-jwt-assertion');
  if (!token) throw new HttpError(401, 'Sign in through Cloudflare Access.');
  const team = process.env.CF_ACCESS_TEAM?.trim();
  const audience = process.env.CF_ACCESS_AUD?.trim();
  if (!team || !/^[a-z0-9-]+$/.test(team) || !audience) throw new HttpError(503, 'Cloudflare Access is not configured.');
  const issuer = `https://${team}.cloudflareaccess.com`;
  if (!jwks || cachedIssuer !== issuer) {
    cachedIssuer = issuer;
    jwks = createRemoteJWKSet(new URL(`${issuer}/cdn-cgi/access/certs`));
  }
  try { return { ...await verifyAccessToken(token, jwks, issuer, audience), development: false }; }
  catch { throw new HttpError(401, 'Authentication failed. Sign in again.'); }
}

export async function currentUser() {
  const who = await identity();
  const user = await db().user.upsert({
    where: { subject: who.subject },
    create: { subject: who.subject, email: who.email },
    update: { email: who.email },
  });
  return { ...user, development: who.development };
}
