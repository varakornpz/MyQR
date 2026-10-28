import 'server-only';
import { createHmac } from 'node:crypto';
import { db } from './db';
import { visitorSecret } from './config';
import { HttpError } from './http';

export function hash(value: string) {
  return createHmac('sha256', visitorSecret()).update(value).digest('hex');
}

export async function limit(key: string, max: number, seconds = 60) {
  const now = Date.now();
  const bucket = `${key}:${Math.floor(now / (seconds * 1000))}`;
  const row = await db().rateLimit.upsert({
    where: { key: bucket }, create: { key: bucket, expiresAt: new Date(now + seconds * 2000) },
    update: { count: { increment: 1 } },
  });
  if (row.count > max) throw new HttpError(429, 'Too many requests. Try again shortly.');
}
