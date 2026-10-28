import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { currentUser } from '@/lib/server/auth';
import { db } from '@/lib/server/db';
import { endpoint, sameOrigin, body, json, HttpError } from '@/lib/server/http';
import { limit } from '@/lib/server/rate-limit';
import { daysSchema, kindSchema, titleSchema, safeDestination, DAY } from '@/lib/policy';

export const runtime = 'nodejs';
const input = z.object({ title: titleSchema, kind: kindSchema, validDays: daysSchema,
  destination: z.string().max(2048).optional(), assetId: z.uuid().optional() }).strict();

export async function POST(request: Request) {
  return endpoint(async () => {
    sameOrigin(request);
    const user = await currentUser();
    await limit(`create:${user.id}`, 20);
    const value = input.parse(await body(request));
    let destination: string | null = null;
    let assetId: string | null = null;
    if (value.kind === 'LINK') {
      try { destination = safeDestination(value.destination ?? ''); }
      catch { throw new HttpError(400, 'Enter a valid HTTP or HTTPS URL.'); }
    } else {
      if (!value.assetId) throw new HttpError(400, 'Upload a file first.');
      const asset = await db().asset.findFirst({ where: { id: value.assetId ?? '', ownerId: user.id, status: { in: ['READY', 'PROCESSING'] } } });
      if (!asset || !asset.contentType.startsWith(value.kind === 'IMAGE' ? 'image/' : 'video/')) throw new HttpError(400, 'Upload a file first.');
      assetId = asset.id;
    }
    const qr = await db().qrCode.create({ data: {
      title: value.title, kind: value.kind, ownerId: user.id, destination, assetId,
      slug: randomBytes(18).toString('base64url'), expiresAt: new Date(Date.now() + value.validDays * DAY),
    }, select: { id: true, slug: true } });
    return json(qr, 201);
  });
}
