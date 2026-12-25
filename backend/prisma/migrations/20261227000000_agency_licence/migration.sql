-- Licence and insurance of the agency (phase 1, piece 5).
--
-- The licence (number and category) is printed in the header of every
-- document; the expiry dates of the licence and of the insurance are reminded
-- on the dashboard. All optional: existing agencies fill them in Settings.

-- AlterTable
ALTER TABLE "AgencySettings" ADD COLUMN     "insuranceCompany" TEXT,
ADD COLUMN     "insuranceExpiry" DATE,
ADD COLUMN     "insurancePolicy" TEXT,
ADD COLUMN     "licenceCategory" TEXT,
ADD COLUMN     "licenceExpiry" DATE,
ADD COLUMN     "licenceNumber" TEXT;

-- Category A or B (LICENCE_CATEGORIES in src/settings/dto/update-settings.dto.ts;
-- db-guards.spec.ts compares them).
ALTER TABLE "AgencySettings" ADD CONSTRAINT "AgencySettings_licenceCategory_check" CHECK ("licenceCategory" IN ('A', 'B'));
