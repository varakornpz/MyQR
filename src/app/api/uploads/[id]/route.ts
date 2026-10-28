import { currentUser } from '@/lib/server/auth';
import { db } from '@/lib/server/db';
import { endpoint, json, HttpError } from '@/lib/server/http';
export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  return endpoint(async () => {
    const user = await currentUser();
    const { id } = await context.params;
    const asset = await db().asset.findFirst({ where: { id, ownerId: user.id }, select: { id: true, status: true } });
    if (!asset) throw new HttpError(404, 'File not found.');
    return json(asset);
  });
}
