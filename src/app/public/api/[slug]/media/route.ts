import { endpoint, json } from '@/lib/server/http';
import { availableQr, publicContent } from '@/lib/server/public-qr';
import { hash, limit } from '@/lib/server/rate-limit';
import { cookies } from 'next/headers';
import { VISITOR_COOKIE, readVisitor } from '@/lib/visitor';
import { visitorSecret, publicOrigin } from '@/lib/server/config';
import { HttpError } from '@/lib/server/http';

export async function GET(request: Request, context: { params: Promise<{ slug: string }> }) {
  return endpoint(async () => {
    if (request.headers.get('sec-fetch-site') === 'cross-site' || (request.headers.get('origin') && request.headers.get('origin') !== publicOrigin())) throw new HttpError(403, 'Cross-origin requests are not allowed.');
    const { slug } = await context.params;
    // Validate/look up the capability before creating rate-limit records, so
    // arbitrary invalid slugs cannot grow the rate-limit table.
    const qr = await availableQr(slug);
    const visitor = readVisitor((await cookies()).get(VISITOR_COOKIE)?.value, visitorSecret()) ?? 'anonymous';
    await limit(`public:${qr.id}`, 300);
    await limit(`media:${qr.id}:${hash(visitor)}`, 30);
    return json(await publicContent(qr));
  });
}
