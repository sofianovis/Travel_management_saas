-- Roadmap step 7: private file storage (StoredFile) and the link columns.
-- Applied by hand with `npx prisma db execute --file <this file>` because
-- the project has no migrations yet and the live database has drifted from
-- schema.prisma (`prisma db push` would drop the SubscriptionPlan,
-- SubscriptionInvoice and SystemAnnouncement tables and the branchId columns
-- of Customer and UmrahPackage). Step 8 folds this into the baseline
-- migration. Additive only: one new table, four new nullable columns.

CREATE TABLE "StoredFile" (
    "id" TEXT NOT NULL,
    "agencyId" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "originalName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "storageKey" TEXT NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "StoredFile_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "StoredFile_storageKey_key" ON "StoredFile"("storageKey");
CREATE INDEX "StoredFile_agencyId_createdAt_idx" ON "StoredFile"("agencyId", "createdAt");
ALTER TABLE "StoredFile" ADD CONSTRAINT "StoredFile_agencyId_fkey"
    FOREIGN KEY ("agencyId") REFERENCES "Agency"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "AgencySettings" ADD COLUMN "logoFileId" TEXT;
ALTER TABLE "Customer" ADD COLUMN "photoFileId" TEXT, ADD COLUMN "passportFileId" TEXT;
ALTER TABLE "GeneralBooking" ADD COLUMN "attachmentFileId" TEXT;

CREATE UNIQUE INDEX "AgencySettings_logoFileId_key" ON "AgencySettings"("logoFileId");
CREATE UNIQUE INDEX "Customer_photoFileId_key" ON "Customer"("photoFileId");
CREATE UNIQUE INDEX "Customer_passportFileId_key" ON "Customer"("passportFileId");
CREATE UNIQUE INDEX "GeneralBooking_attachmentFileId_key" ON "GeneralBooking"("attachmentFileId");

ALTER TABLE "AgencySettings" ADD CONSTRAINT "AgencySettings_logoFileId_fkey"
    FOREIGN KEY ("logoFileId") REFERENCES "StoredFile"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Customer" ADD CONSTRAINT "Customer_photoFileId_fkey"
    FOREIGN KEY ("photoFileId") REFERENCES "StoredFile"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Customer" ADD CONSTRAINT "Customer_passportFileId_fkey"
    FOREIGN KEY ("passportFileId") REFERENCES "StoredFile"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "GeneralBooking" ADD CONSTRAINT "GeneralBooking_attachmentFileId_fkey"
    FOREIGN KEY ("attachmentFileId") REFERENCES "StoredFile"("id") ON DELETE SET NULL ON UPDATE CASCADE;
