ALTER TABLE "AssetTransfer" DROP CONSTRAINT "AssetTransfer_assetId_fkey";
ALTER TABLE "AssetTransfer" ADD CONSTRAINT "AssetTransfer_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "Asset"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AssetTransfer" DROP CONSTRAINT "AssetTransfer_lease_check";
ALTER TABLE "AssetTransfer" ADD CONSTRAINT "AssetTransfer_lease_check" CHECK (
  ("state" = 'RUNNING' AND "leaseUntil" IS NOT NULL AND "leaseToken" IS NOT NULL)
  OR ("state" <> 'RUNNING' AND "leaseUntil" IS NULL AND "leaseToken" IS NULL)
);
