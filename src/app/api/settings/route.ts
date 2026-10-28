import { z } from 'zod';
import { db } from '@/lib/server/db';
import { getSettings, requireAdmin } from '@/lib/server/app-settings';
import { endpoint, sameOrigin, body, json, HttpError } from '@/lib/server/http';
import { limit } from '@/lib/server/rate-limit';

export async function GET() {
  return endpoint(async () => { await requireAdmin(); return json(await getSettings()); });
}
export async function PATCH(request: Request) {
  return endpoint(async () => {
    sameOrigin(request);
    const admin = await requireAdmin();
    await limit(`settings:${admin.id}`, 15);
    const value = z.object({
      defaultValidityDays: z.number().int().min(1).max(365),
      maxImageMb: z.number().int().min(1).max(100),
      maxVideoMb: z.number().int().min(1).max(1024),
      mediaUrlTtlSeconds: z.number().int().min(60).max(3600),
      version: z.number().int().positive(),
    }).strict().parse(await body(request));
    const { version, ...settings } = value;
    const changed = await db().appSettings.updateMany({
      where: { id: 'app', version }, data: { ...settings, version: { increment: 1 }, updatedById: admin.id },
    });
    if (!changed.count) throw new HttpError(409, 'Settings changed in another session. Reload and try again.');
    return json(await getSettings());
  });
}
