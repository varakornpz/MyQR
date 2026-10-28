import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { endpoint, sameOrigin } from '@/lib/server/http';
import { availableQr, publicContent } from '@/lib/server/public-qr';
import { db } from '@/lib/server/db';
import { hash, limit } from '@/lib/server/rate-limit';
import { visitorSecret } from '@/lib/server/config';
import { VISITOR_COOKIE, readVisitor, newVisitor, visitorSignature, visitorCookieOptions } from '@/lib/visitor';

export async function POST(request: Request, context: { params: Promise<{ slug: string }> }) {
  return endpoint(async () => {
    sameOrigin(request, true);
    const { slug } = await context.params;
    const qr = await availableQr(slug);
    await limit(`public:${qr.id}`, 300);
    const jar = await cookies();
    const secret = visitorSecret();
    const visitorId = readVisitor(jar.get(VISITOR_COOKIE)?.value, secret) ?? newVisitor(secret).id;
    await limit(`open:${qr.id}:${hash(visitorId)}`, 20);
    const content = await publicContent(qr);
    // PostgreSQL unique constraint deduplicates simultaneous requests (including React Strict Mode).
    await db().openEvent.createMany({ data: [{ qrId: qr.id, visitorHash: hash(visitorId), window: Math.floor(Date.now() / 1800_000) }], skipDuplicates: true });
    const response = NextResponse.json(content, { headers: { 'Cache-Control': 'private, no-store' } });
    response.cookies.set(VISITOR_COOKIE, `${visitorId}.${visitorSignature(visitorId, secret)}`, visitorCookieOptions());
    return response;
  });
}
