import { currentUser } from '@/lib/server/auth';
import { db } from '@/lib/server/db';
import { endpoint, sameOrigin, json, HttpError } from '@/lib/server/http';
import { queueTransfer } from '@/lib/server/storage';
import { limit } from '@/lib/server/rate-limit';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return endpoint(async () => {
    sameOrigin(request);
    const user = await currentUser();
    await limit(`complete:${user.id}`, 15);
    const { id } = await context.params;
    const asset = await db().asset.findFirst({ where: { id, ownerId: user.id }, include: { transfer: { select: { state: true } } } });
    if (!asset) throw new HttpError(404, 'File not found.');
    if (asset.status === 'READY' && asset.transfer?.state !== 'FAILED') return json({ assetId: id, status: 'READY' });
    if (asset.uploadStore !== 'R2') throw new HttpError(409, 'Choose the file again to use the new upload service.');
    await queueTransfer(db(), asset);
    return json({ assetId: id, status: asset.status === 'READY' ? 'READY' : 'PROCESSING' }, 202);
  });
}
