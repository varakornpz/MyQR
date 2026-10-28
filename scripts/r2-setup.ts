import { config } from 'dotenv';
config({ path: '.env.local', quiet: true });
const { stagingStorage, stagingBucket } = await import('../src/lib/storage-io');
const { CreateBucketCommand, HeadBucketCommand, PutBucketCorsCommand, PutBucketLifecycleConfigurationCommand } = await import('@aws-sdk/client-s3');
const s3 = stagingStorage(); const Bucket = stagingBucket();
try {
  if (process.env.R2_ENDPOINT) {
    try { await s3.send(new HeadBucketCommand({ Bucket })); }
    catch { await s3.send(new CreateBucketCommand({ Bucket })); }
  }
  // Production bucket must already exist. This explicitly manages its policies.
  await s3.send(new HeadBucketCommand({ Bucket }));
  await s3.send(new PutBucketCorsCommand({ Bucket, CORSConfiguration: { CORSRules: [{
    AllowedOrigins: [new URL(process.env.APP_URL!).origin], AllowedMethods: ['PUT'], AllowedHeaders: ['Content-Type', 'Content-Length'], MaxAgeSeconds: 300,
  }] } }));
  await s3.send(new PutBucketLifecycleConfigurationCommand({ Bucket, LifecycleConfiguration: { Rules: [
    { ID: 'abandoned-uploads', Status: 'Enabled', Filter: { Prefix: 'uploads/' }, Expiration: { Days: 1 } },
    { ID: 'orphan-sealed-copies', Status: 'Enabled', Filter: { Prefix: 'sealed/' }, Expiration: { Days: 7 } },
  ] } }));
  console.log(process.env.R2_ENDPOINT ? 'Local R2 emulator configured (not Cloudflare R2).' : 'R2 upload bucket CORS and cleanup configured.');
} finally { s3.destroy(); }
