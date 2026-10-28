import { randomBytes } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { VISITOR_COOKIE, readVisitor, newVisitor, visitorCookieOptions } from '@/lib/visitor';
import { visitorSecret } from '@/lib/server/config';
import { isPublicRoute, requestSecurityHeaders } from '@/lib/security-headers';

export function proxy(request: NextRequest) {
  const publicRoute = isPublicRoute(request.nextUrl.pathname);
  const nonce = randomBytes(16).toString('base64');
  const headers = requestSecurityHeaders(request.headers, nonce, publicRoute);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set('Cache-Control', 'private, no-store');
  response.headers.set('Content-Security-Policy', headers.get('Content-Security-Policy')!);
  // HTML is dynamic and carries a fresh nonce. Never cache it or trust a supplied nonce.
  response.headers.set('Cross-Origin-Opener-Policy', 'same-origin');
  if (publicRoute) response.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  // Mint the visitor before hydration so simultaneous first opens deduplicate.
  if (/^\/public\/[A-Za-z0-9_-]{24}\/?$/.test(request.nextUrl.pathname)) {
    const secret = visitorSecret();
    if (!readVisitor(request.cookies.get(VISITOR_COOKIE)?.value, secret)) response.cookies.set(VISITOR_COOKIE, newVisitor(secret).cookie, visitorCookieOptions());
  }
  return response;
}
export const config = { matcher: ['/((?!api|_next/static|_next/image|favicon.ico).*)'] };
