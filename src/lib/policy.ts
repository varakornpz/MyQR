import { z } from 'zod';

export const kindSchema = z.enum(['LINK', 'IMAGE', 'VIDEO']);
export type Kind = z.infer<typeof kindSchema>;
export const DAY = 86_400_000;
export const titleSchema = z.string().trim().min(1, 'Enter a name.').max(120);
export const daysSchema = z.number().int().min(1).max(365);

export function safeDestination(input: string): string {
  const url = new URL(input);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    throw new Error('Use an HTTP or HTTPS URL without credentials.');
  }
  return url.href;
}

export function isAvailable(qr: { enabled: boolean; expiresAt: Date }, now = new Date()) {
  return qr.enabled && qr.expiresAt > now;
}

export function signedTtl(expiresAt: Date, configured = 900, now = Date.now()) {
  return Math.max(0, Math.min(configured, Math.floor((expiresAt.getTime() - now) / 1000)));
}

export const MIME_TYPES = {
  'image/jpeg': { ext: 'jpg', kind: 'IMAGE' },
  'image/png': { ext: 'png', kind: 'IMAGE' },
  'image/webp': { ext: 'webp', kind: 'IMAGE' },
  'video/mp4': { ext: 'mp4', kind: 'VIDEO' },
  'video/webm': { ext: 'webm', kind: 'VIDEO' },
  'video/quicktime': { ext: 'mov', kind: 'VIDEO' },
} as const;
export type MediaMime = keyof typeof MIME_TYPES;

// Some mobile file pickers omit a MIME type for .mov. The backend still verifies
// both declared metadata and the detected file signature before queueing a file.
export function uploadMime(file: { type: string; name: string }): MediaMime | null {
  if (Object.hasOwn(MIME_TYPES, file.type)) return file.type as MediaMime;
  if ((!file.type || file.type === 'application/octet-stream') && /\.mov$/i.test(file.name)) return 'video/quicktime';
  return null;
}
