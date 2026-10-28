import 'server-only';
import { z } from 'zod';

export function appOrigin() {
  const url = new URL(process.env.APP_URL ?? 'http://localhost:3000');
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Invalid APP_URL');
  if (process.env.NODE_ENV === 'production' && url.protocol !== 'https:') throw new Error('Production APP_URL requires HTTPS');
  return url.origin;
}

export function publicOrigin() {
  const value = process.env.PUBLIC_URL?.trim();
  if (!value) return appOrigin();
  const url = new URL(value);
  if (!['http:', 'https:'].includes(url.protocol) || (process.env.NODE_ENV === 'production' && url.protocol !== 'https:')) throw new Error('Invalid PUBLIC_URL');
  return url.origin;
}

export function required(name: string) {
  const value = process.env[name]?.trim();
  if (!value || value.startsWith('CHANGE_ME')) throw new Error(`Missing configuration: ${name}`);
  return value;
}

export function visitorSecret() {
  return z.string().min(32).parse(required('VISITOR_SECRET'));
}

export function storageConfigured() {
  return ['S3_ENDPOINT', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY', 'S3_BUCKET', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET'].every(k => Boolean(process.env[k]?.trim())) && Boolean(process.env.R2_ACCOUNT_ID?.trim() || (process.env.NODE_ENV !== 'production' && process.env.R2_ENDPOINT?.trim()));
}
