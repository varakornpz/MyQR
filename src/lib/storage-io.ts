import { S3Client, GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
function required(key: string) { const value = process.env[key]?.trim(); if (!value || value.startsWith('CHANGE_ME')) throw new Error(`Missing configuration: ${key}`); return value; }


// Presigned URLs must use the browser-facing endpoint. Server operations can use
// the Docker network endpoint so media validation never leaves the host.
export function mediaStorage(publicEndpoint = false) {
  const endpoint = required(publicEndpoint ? 'S3_ENDPOINT' : (process.env.S3_INTERNAL_ENDPOINT?.trim() ? 'S3_INTERNAL_ENDPOINT' : 'S3_ENDPOINT'));
  const url = new URL(endpoint);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash || url.pathname !== '/') throw new Error('Invalid S3 endpoint');
  if (publicEndpoint && process.env.NODE_ENV === 'production' && url.protocol !== 'https:') throw new Error('Production S3_ENDPOINT requires HTTPS');
  return new S3Client({ region: process.env.S3_REGION?.trim() || 'us-east-1', endpoint: url.origin, forcePathStyle: true,
    credentials: { accessKeyId: required('S3_ACCESS_KEY_ID'), secretAccessKey: required('S3_SECRET_ACCESS_KEY') },
    requestChecksumCalculation: 'WHEN_REQUIRED', responseChecksumValidation: 'WHEN_REQUIRED',
  });
}
export const mediaBucket = () => required('S3_BUCKET');

export async function mediaUrl(key: string, seconds: number) {
  return getSignedUrl(mediaStorage(true), new GetObjectCommand({
    Bucket: mediaBucket(), Key: key, ResponseCacheControl: 'private, no-store', ResponseContentDisposition: 'inline',
  }), { expiresIn: seconds });
}

export function r2Endpoint() {
  const local = process.env.R2_ENDPOINT?.trim();
  if (local) {
    const url = new URL(local);
    if (process.env.NODE_ENV === 'production' || !['localhost', '127.0.0.1'].includes(url.hostname) || url.protocol !== 'http:' || url.pathname !== '/' || url.username || url.password || url.search || url.hash) throw new Error('R2_ENDPOINT is only allowed for local emulation');
    return url.origin;
  }
  const account = required('R2_ACCOUNT_ID');
  if (!/^[a-f0-9]{32}$/.test(account)) throw new Error('Invalid R2_ACCOUNT_ID');
  return `https://${account}.r2.cloudflarestorage.com`;
}
export function stagingStorage() {
  return new S3Client({ endpoint: r2Endpoint(), region: 'auto', forcePathStyle: true,
    credentials: { accessKeyId: required('R2_ACCESS_KEY_ID'), secretAccessKey: required('R2_SECRET_ACCESS_KEY') },
    requestChecksumCalculation: 'WHEN_REQUIRED', responseChecksumValidation: 'WHEN_REQUIRED' });
}
export const stagingBucket = () => required('R2_BUCKET');
