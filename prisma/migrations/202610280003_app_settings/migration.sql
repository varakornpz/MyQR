-- CreateTable
CREATE TABLE "AppSettings" (
    "id" TEXT NOT NULL DEFAULT 'app',
    "defaultValidityDays" INTEGER NOT NULL DEFAULT 30,
    "maxImageMb" INTEGER NOT NULL DEFAULT 10,
    "maxVideoMb" INTEGER NOT NULL DEFAULT 250,
    "mediaUrlTtlSeconds" INTEGER NOT NULL DEFAULT 900,
    "version" INTEGER NOT NULL DEFAULT 1,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "updatedById" UUID,

    CONSTRAINT "AppSettings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AppSettings_updatedById_idx" ON "AppSettings"("updatedById");

-- AddForeignKey
ALTER TABLE "AppSettings" ADD CONSTRAINT "AppSettings_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "AppSettings" ADD CONSTRAINT "AppSettings_bounds_check" CHECK (
    "id" = 'app' AND "defaultValidityDays" BETWEEN 1 AND 365
    AND "maxImageMb" BETWEEN 1 AND 100 AND "maxVideoMb" BETWEEN 1 AND 1024
    AND "mediaUrlTtlSeconds" BETWEEN 60 AND 3600 AND "version" > 0
);
INSERT INTO "AppSettings" ("id", "updatedAt") VALUES ('app', CURRENT_TIMESTAMP);

