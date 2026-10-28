import { endpoint, json } from '@/lib/server/http';
import { availableQr, publicContent } from '@/lib/server/public-qr';
import { hash, limit } from '@/lib/server/rate-limit';
import { cookies } from 'next/headers';
import { VISITOR_COOKIE } from '@/lib/visitor';

export async function GET(_request: Request, context: { params: Promise<{ slug: string }> }) {
  return endpoint(async () => {
    const { slug } = await context.params;
    await limit(`media:${slug}:${hash((await cookies()).get(VISITOR_COOKIE)?.value ?? 'anonymous')}`, 30);
    return json(await publicContent(await availableQr(slug)));
  });
}
