ALTER TYPE "AssetStatus" ADD VALUE 'PROCESSING';
ALTER TYPE "AssetStatus" ADD VALUE 'FAILED';
ALTER TABLE "Asset" ADD COLUMN "uploadStore" TEXT NOT NULL DEFAULT 'SEAWEEDFS', ADD COLUMN "sha256" TEXT;
ALTER TABLE "Asset" ADD CONSTRAINT "Asset_uploadStore_check" CHECK ("uploadStore" IN ('SEAWEEDFS', 'R2')),
ADD CONSTRAINT "Asset_sha256_check" CHECK ("sha256" IS NULL OR "sha256" ~ '^[a-f0-9]{64}$');
CREATE TYPE "TransferState" AS ENUM ('QUEUED', 'RUNNING', 'DONE', 'FAILED');
CREATE TABLE "AssetTransfer" (
  "assetId" UUID PRIMARY KEY REFERENCES "Asset"("id") ON DELETE CASCADE,
  "sourceKey" TEXT NOT NULL,
  "sourceETag" TEXT NOT NULL,
  "state" "TransferState" NOT NULL DEFAULT 'QUEUED',
  "attempts" INTEGER NOT NULL DEFAULT 0 CHECK ("attempts" >= 0),
  "availableAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "leaseUntil" TIMESTAMPTZ(3),
  "leaseToken" UUID,
  "lastError" TEXT,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "AssetTransfer_lease_check" CHECK (("state" = 'RUNNING') = ("leaseUntil" IS NOT NULL AND "leaseToken" IS NOT NULL))
);
CREATE INDEX "AssetTransfer_state_availableAt_idx" ON "AssetTransfer"("state", "availableAt");
CREATE INDEX "AssetTransfer_state_leaseUntil_idx" ON "AssetTransfer"("state", "leaseUntil");
