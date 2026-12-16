-- Settings (roadmap step 14).
--
-- 1. Agency details the settings page asked for but never stored: contacts,
--    bank account and printed terms. Existing agencies start with none.
-- 2. A branch with history is closed instead of deleted: deleting one left its
--    bookings, payments and shifts without a branch.

ALTER TABLE "AgencySettings"
  ADD COLUMN "email" TEXT,
  ADD COLUMN "bankName" TEXT,
  ADD COLUMN "rib" TEXT,
  ADD COLUMN "whatsapp" TEXT,
  ADD COLUMN "facebookUrl" TEXT,
  ADD COLUMN "instagramUrl" TEXT,
  ADD COLUMN "workingHours" TEXT,
  ADD COLUMN "bookingTerms" TEXT,
  ADD COLUMN "cancellationPolicy" TEXT;

-- Customers pay into this account: a malformed number must not be stored.
ALTER TABLE "AgencySettings" ADD CONSTRAINT "AgencySettings_rib_check" CHECK ("rib" ~ '^[0-9]{20}$');

ALTER TABLE "Branch" ADD COLUMN "closedAt" TIMESTAMP(3);
ALTER TABLE "Branch" ADD CONSTRAINT "Branch_main_open_check" CHECK ("closedAt" IS NULL OR NOT "isMain");
