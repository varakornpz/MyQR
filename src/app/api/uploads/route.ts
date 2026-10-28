import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { currentUser } from '@/lib/server/auth';
import { db } from '@/lib/server/db';
import { endpoint, sameOrigin, body, json, HttpError } from '@/lib/server/http';
import { prepareUpload } from '@/lib/server/storage';
import { limit } from '@/lib/server/rate-limit';
import { MIME_TYPES, type MediaMime } from '@/lib/policy';
import { storageConfigured } from '@/lib/server/config';
import { getSettings } from '@/lib/server/app-settings';

export async function POST(request: Request) {
  return endpoint(async () => {
    sameOrigin(request);
    const user = await currentUser();
    if (!storageConfigured()) throw new HttpError(503, 'Configure R2 and SeaweedFS in .env.local before uploading.');
    await limit(`upload:${user.id}`, 10);
    await limit(`upload-day:${user.id}`, 100, 86400);
    const value = z.object({ filename: z.string().trim().min(1).max(255), contentType: z.enum(Object.keys(MIME_TYPES) as [MediaMime, ...MediaMime[]]), size: z.number().int().positive() }).strict().parse(await body(request));
    const spec = MIME_TYPES[value.contentType];
    const settings = await getSettings();
    const maxMb = spec.kind === 'VIDEO' ? settings.maxVideoMb : settings.maxImageMb;
    if (value.size > maxMb * 1024 * 1024) throw new HttpError(413, `File size must not exceed ${maxMb} MB`);
    const id = randomUUID();
    const uploadKey = `uploads/${user.id}/${id}.${spec.ext}`;
    const objectKey = `media/${user.id}/${id}.${spec.ext}`;
    const url = await prepareUpload(uploadKey, value.contentType, value.size);
    await db().asset.create({ data: { id, ownerId: user.id, uploadKey, objectKey, uploadStore: 'R2', ...value } });
    return json({ assetId: id, uploadUrl: url }, 201);
  });
}
