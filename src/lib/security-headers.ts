// Pure helpers shared by Proxy and security regression tests. No client input
// selects whether a route is public or grants any authentication permission.
export function isPublicRoute(pathname: string) {
  return pathname === '/public' || pathname.startsWith('/public/');
}
export function securityPolicy(nonce: string, publicRoute: boolean, development = process.env.NODE_ENV === 'development') {
  const media = process.env.S3_ENDPOINT?.trim() ? new URL(process.env.S3_ENDPOINT).origin : '';
  const account = process.env.R2_ACCOUNT_ID?.trim();
  const staging = development && process.env.R2_ENDPOINT?.trim() ? new URL(process.env.R2_ENDPOINT).origin : account && /^[a-f0-9]{32}$/.test(account) ? `https://${account}.r2.cloudflarestorage.com` : '';
  return `default-src 'self'; script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${development ? " 'unsafe-eval'" : ''}; script-src-attr 'none'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: ${media}; media-src 'self' blob: ${media}; connect-src 'self' ${media} ${publicRoute ? '' : staging}${development ? ' http://127.0.0.1:* ws://127.0.0.1:*' : ''}; font-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'`;
}
export function requestSecurityHeaders(incoming: Headers, nonce: string, publicRoute: boolean) {
  const headers = new Headers(incoming);
  // These are internal rendering hints, never trusted from the incoming client.
  headers.set('x-nonce', nonce);
  headers.set('Content-Security-Policy', securityPolicy(nonce, publicRoute));
  if (publicRoute) {
    // A public render/API must not accidentally inherit a creator's edge identity.
    for (const name of ['cf-access-jwt-assertion', 'cf-access-authenticated-user-email', 'cf-access-client-id', 'cf-access-client-secret']) headers.delete(name);
  }
  return headers;
}
