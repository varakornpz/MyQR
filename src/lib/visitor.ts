import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
export const VISITOR_COOKIE = 'myqr_visitor_v1';
export function visitorSignature(id: string, secret: string) {
  return createHmac('sha256', secret).update(id).digest('hex');
}
export function readVisitor(value: string | undefined, secret: string) {
  const parts = (value ?? '').split('.');
  if (parts.length !== 2) return null;
  const [id, signature] = parts;
  if (!/^[a-f0-9-]{36}$/.test(id ?? '') || !/^[a-f0-9]{64}$/.test(signature ?? '')) return null;
  const expected = visitorSignature(id, secret);
  return timingSafeEqual(Buffer.from(signature), Buffer.from(expected)) ? id : null;
}
export function newVisitor(secret: string) {
  const id = randomUUID();
  return { id, cookie: `${id}.${visitorSignature(id, secret)}` };
}
export const visitorCookieOptions = () => ({ httpOnly: true, sameSite: 'lax' as const, secure: process.env.NODE_ENV === 'production', path: '/public', maxAge: 60 * 60 * 24 * 365 });
