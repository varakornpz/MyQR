import 'server-only';
import { db } from './db';
import { HttpError } from './http';
import { isAvailable, signedTtl, safeDestination } from '@/lib/policy';
import { getSettings } from './app-settings';
import { mediaUrl } from './storage';

export async function availableQr(slug: string) {
  if (!/^[A-Za-z0-9_-]{24}$/.test(slug)) throw new HttpError(404, 'QR code not found.');
  const qr = await db().qrCode.findUnique({ where: { slug }, include: { asset: true } });
  if (!qr) throw new HttpError(404, 'QR code not found.');
  if (!isAvailable(qr)) throw new HttpError(410, 'This QR code has expired or been paused.');
  return qr;
}

export async function publicContent(qr: Awaited<ReturnType<typeof availableQr>>) {
  if (qr.kind === 'LINK') {
    // Recheck stored values at the output boundary, including legacy/imported data.
    let url: string;
    try { url = safeDestination(qr.destination ?? ''); } catch { throw new HttpError(404, 'This link is unavailable.'); }
    return { kind: qr.kind, url, contentType: null, ttl: null };
  }
  if (qr.asset?.status === 'PROCESSING') throw new HttpError(503, 'This file is processing. Please try again shortly.');
  if (qr.asset?.status === 'FAILED') throw new HttpError(503, 'This file is unavailable. Please contact its creator.');
  if (!qr.asset || qr.asset.status !== 'READY') throw new HttpError(404, 'The file is not ready.');
  const ttl = signedTtl(qr.expiresAt, (await getSettings()).mediaUrlTtlSeconds);
  if (ttl < 1) throw new HttpError(410, 'This QR code has expired.');
  return { kind: qr.kind, url: await mediaUrl(qr.asset.objectKey, ttl), contentType: qr.asset.contentType, ttl };
}
