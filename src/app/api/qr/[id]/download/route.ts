import QRCode from 'qrcode';
import { currentUser } from '@/lib/server/auth';
import { db } from '@/lib/server/db';
import { publicOrigin } from '@/lib/server/config';
import { endpoint, HttpError } from '@/lib/server/http';

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  return endpoint(async () => {
    const user = await currentUser();
    const { id } = await context.params;
    const qr = await db().qrCode.findFirst({ where: { id, ownerId: user.id }, select: { slug: true } });
    if (!qr) throw new HttpError(404, 'QR code not found.');
    const url = `${publicOrigin()}/public/${qr.slug}`;
    const svg = new URL(request.url).searchParams.get('format') === 'svg';
    const output = svg ? await QRCode.toString(url, { type: 'svg', margin: 4, errorCorrectionLevel: 'M' })
      : new Uint8Array(await QRCode.toBuffer(url, { type: 'png', width: 1200, margin: 4, errorCorrectionLevel: 'M' }));
    return new Response(output, { headers: {
      'Content-Type': svg ? 'image/svg+xml' : 'image/png',
      'Content-Disposition': `attachment; filename="qr-${qr.slug}.${svg ? 'svg' : 'png'}"`,
      'Cache-Control': 'private, no-store',
    } });
  });
}
