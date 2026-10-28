-- Prisma does not express CHECK constraints in its schema. Keep these in SQL migrations.
ALTER TABLE "QrCode" ADD CONSTRAINT "QrCode_content_check" CHECK (
  ("kind" = 'LINK' AND "destination" IS NOT NULL AND "assetId" IS NULL)
  OR ("kind" IN ('IMAGE', 'VIDEO') AND "destination" IS NULL AND "assetId" IS NOT NULL)
);
ALTER TABLE "QrCode" ADD CONSTRAINT "QrCode_title_check" CHECK (length(trim("title")) BETWEEN 1 AND 120);
ALTER TABLE "QrCode" ADD CONSTRAINT "QrCode_slug_check" CHECK ("slug" ~ '^[A-Za-z0-9_-]{24}$');
ALTER TABLE "QrCode" ADD CONSTRAINT "QrCode_destination_check" CHECK ("destination" IS NULL OR "destination" ~ '^https?://');
ALTER TABLE "Asset" ADD CONSTRAINT "Asset_size_check" CHECK ("size" > 0);
ALTER TABLE "Asset" ADD CONSTRAINT "Asset_type_check" CHECK ("contentType" IN ('image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm'));
ALTER TABLE "OpenEvent" ADD CONSTRAINT "OpenEvent_window_check" CHECK ("window" >= 0);
ALTER TABLE "RateLimit" ADD CONSTRAINT "RateLimit_count_check" CHECK ("count" > 0);
