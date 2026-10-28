-- Keep existing media valid while allowing signature-verified QuickTime uploads.
ALTER TABLE "Asset"
  DROP CONSTRAINT "Asset_type_check",
  ADD CONSTRAINT "Asset_type_check" CHECK (
    "contentType" IN ('image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm', 'video/quicktime')
  );
