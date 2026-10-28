import { NextResponse, type NextRequest } from 'next/server';
import { VISITOR_COOKIE, readVisitor, newVisitor, visitorCookieOptions } from '@/lib/visitor';
import { visitorSecret } from '@/lib/server/config';

// Establish the anonymous visitor before the viewer's first API request. This also
// avoids double-counting first-load remounts that race the first API Set-Cookie.
export function proxy(request: NextRequest) {
  const response = NextResponse.next();
  response.headers.set('Cache-Control', 'private, no-store');
  response.headers.set('Content-Security-Policy', contentSecurityPolicy());
  if (!request.nextUrl.pathname.startsWith('/public/')) return response;
  const secret = visitorSecret();
  if (!readVisitor(request.cookies.get(VISITOR_COOKIE)?.value, secret)) {
    response.cookies.set(VISITOR_COOKIE, newVisitor(secret).cookie, visitorCookieOptions());
  }
  return response;
}
export function contentSecurityPolicy() {
  const endpoint = process.env.S3_ENDPOINT?.trim();
  const origin = endpoint ? new URL(endpoint).origin : '';
  const account = process.env.R2_ACCOUNT_ID?.trim();
  const staging = process.env.NODE_ENV !== 'production' && process.env.R2_ENDPOINT?.trim() ? new URL(process.env.R2_ENDPOINT).origin : account && /^[a-f0-9]{32}$/.test(account) ? `https://${account}.r2.cloudflarestorage.com` : '';
  const dev = process.env.NODE_ENV === 'development';
  return `default-src 'self'; script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ''}; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: ${origin}; media-src 'self' blob: ${origin}; connect-src 'self' ${origin} ${staging}${dev ? ' http://127.0.0.1:* ws://127.0.0.1:*' : ''}; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'`;
}
export const config = { matcher: ['/((?!api|_next/static|_next/image|favicon.ico).*)'] };
