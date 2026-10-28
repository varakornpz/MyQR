import { config } from 'dotenv';
import { S3Client, PutBucketCorsCommand, PutBucketLifecycleConfigurationCommand, HeadBucketCommand } from '@aws-sdk/client-s3';
config({ path: '.env.local', quiet: true });
function required(key: string) { const value = process.env[key]?.trim(); if (!value || value.startsWith('CHANGE_ME')) throw new Error(`Configure ${key}`); return value; }
const endpoint = required('S3_INTERNAL_ENDPOINT');
const s3 = new S3Client({ endpoint, region: process.env.S3_REGION || 'us-east-1', forcePathStyle: true,
  credentials: { accessKeyId: required('S3_ACCESS_KEY_ID'), secretAccessKey: required('S3_SECRET_ACCESS_KEY') },
  requestChecksumCalculation: 'WHEN_REQUIRED', responseChecksumValidation: 'WHEN_REQUIRED' });
const Bucket = required('S3_BUCKET');
for (let attempt = 0; ; attempt++) {
  try { await s3.send(new HeadBucketCommand({ Bucket })); break; }
  catch (error) { if (attempt >= 29) throw error; await new Promise(resolve => setTimeout(resolve, 1000)); }
}
const origins = [...new Set([required('APP_URL'), required('PUBLIC_URL')].map(value => new URL(value).origin))];
await s3.send(new PutBucketCorsCommand({ Bucket, CORSConfiguration: { CORSRules: [{
  AllowedOrigins: origins, AllowedMethods: ['GET', 'HEAD'], AllowedHeaders: ['Content-Type', 'Content-Length', 'Range'],
  ExposeHeaders: ['ETag', 'Content-Length', 'Content-Range', 'Accept-Ranges'], MaxAgeSeconds: 300,
}] } }));
await s3.send(new PutBucketLifecycleConfigurationCommand({ Bucket, LifecycleConfiguration: { Rules: [{
  ID: 'remove-transfer-temporaries-after-one-day', Status: 'Enabled', Filter: { Prefix: 'transfers/' }, Expiration: { Days: 1 },
}] } }));
console.log('SeaweedFS bucket reachable; CORS and staging cleanup configured. Final media is retained.');
s3.destroy();
