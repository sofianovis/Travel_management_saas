-- Step 8: (1) flags that were nullable in the database but never meant to be;
-- existing NULLs take the column default first. Airline.code stays optional.
-- (2) Indexes on the columns every tenant-scoped query filters on (audit P2):
-- agency + branch, agency + date, and the foreign keys used in lookups.

UPDATE "Agency" SET "isActive" = true WHERE "isActive" IS NULL;
UPDATE "User" SET "isActive" = true WHERE "isActive" IS NULL;
UPDATE "AgencySettings" SET "updatedAt" = CURRENT_TIMESTAMP WHERE "updatedAt" IS NULL;

-- AlterTable
ALTER TABLE "Agency" ALTER COLUMN "isActive" SET NOT NULL;

-- AlterTable
ALTER TABLE "User" ALTER COLUMN "isActive" SET NOT NULL;

-- AlterTable
ALTER TABLE "AgencySettings" ALTER COLUMN "updatedAt" SET NOT NULL;

-- CreateIndex
CREATE INDEX "Branch_agencyId_idx" ON "Branch"("agencyId");

-- CreateIndex
CREATE INDEX "User_agencyId_idx" ON "User"("agencyId");

-- CreateIndex
CREATE INDEX "User_branchId_idx" ON "User"("branchId");

-- CreateIndex
CREATE INDEX "Customer_agencyId_branchId_idx" ON "Customer"("agencyId", "branchId");

-- CreateIndex
CREATE INDEX "UmrahPackage_agencyId_branchId_idx" ON "UmrahPackage"("agencyId", "branchId");

-- CreateIndex
CREATE INDEX "Pilgrim_packageId_idx" ON "Pilgrim"("packageId");

-- CreateIndex
CREATE INDEX "Pilgrim_linkedCustomerId_idx" ON "Pilgrim"("linkedCustomerId");

-- CreateIndex
CREATE INDEX "FinanceTransaction_agencyId_branchId_idx" ON "FinanceTransaction"("agencyId", "branchId");

-- CreateIndex
CREATE INDEX "FinanceTransaction_agencyId_date_idx" ON "FinanceTransaction"("agencyId", "date");

-- CreateIndex
CREATE INDEX "FinanceTransaction_customerId_idx" ON "FinanceTransaction"("customerId");

-- CreateIndex
CREATE INDEX "FinanceTransaction_shiftId_idx" ON "FinanceTransaction"("shiftId");

-- CreateIndex
CREATE INDEX "GeneralBooking_agencyId_branchId_idx" ON "GeneralBooking"("agencyId", "branchId");

-- CreateIndex
CREATE INDEX "GeneralBooking_agencyId_date_idx" ON "GeneralBooking"("agencyId", "date");

-- CreateIndex
CREATE INDEX "GeneralBooking_customerId_idx" ON "GeneralBooking"("customerId");

-- CreateIndex
CREATE INDEX "GeneralBooking_shiftId_idx" ON "GeneralBooking"("shiftId");

-- CreateIndex
CREATE INDEX "TillShift_agencyId_branchId_idx" ON "TillShift"("agencyId", "branchId");

-- CreateIndex
CREATE INDEX "TillShift_userId_status_idx" ON "TillShift"("userId", "status");

-- CreateIndex
CREATE INDEX "ActivityLog_agencyId_createdAt_idx" ON "ActivityLog"("agencyId", "createdAt");

