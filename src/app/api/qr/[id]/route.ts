import { z } from 'zod';
import { currentUser } from '@/lib/server/auth';
import { db } from '@/lib/server/db';
import { endpoint, sameOrigin, body, json, HttpError } from '@/lib/server/http';
import { daysSchema, titleSchema, DAY } from '@/lib/policy';
import { limit } from '@/lib/server/rate-limit';

type Context = { params: Promise<{ id: string }> };
export async function PATCH(request: Request, context: Context) {
  return endpoint(async () => {
    sameOrigin(request);
    const user = await currentUser();
    await limit(`edit:${user.id}`, 60);
    const { id } = await context.params;
    const value = z.object({ title: titleSchema.optional(), enabled: z.boolean().optional(), validDays: daysSchema.optional() }).strict().parse(await body(request));
    const result = await db().qrCode.updateMany({ where: { id, ownerId: user.id }, data: {
      ...(value.title !== undefined ? { title: value.title } : {}),
      ...(value.enabled !== undefined ? { enabled: value.enabled } : {}),
      ...(value.validDays !== undefined ? { expiresAt: new Date(Date.now() + value.validDays * DAY) } : {}),
    } });
    if (!result.count) throw new HttpError(404, 'QR code not found.');
    return json({ ok: true });
  });
}
