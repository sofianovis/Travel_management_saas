-- Missing documents (phase 2, piece 4, step C).
--
-- * Each agency chooses what a pilgrim's file must hold to be complete. All
--   start with six; the vaccination certificate and the parents' authorisation
--   are off until the agency turns them on.
-- * Two papers stay in the agency's folder, so staff tick them: the signed
--   contract and the parents' authorisation. The day and the person are kept.
--
-- Nothing existing changes, and nothing is refused for a missing document.

-- AlterTable
ALTER TABLE "AgencySettings" ADD COLUMN     "pilgrimDocuments" TEXT[] DEFAULT ARRAY['passport', 'passport_scan', 'passport_validity', 'photo', 'vaccine', 'contract']::TEXT[];

-- AlterTable
ALTER TABLE "Pilgrim" ADD COLUMN     "contractSignedAt" TIMESTAMP(3),
ADD COLUMN     "contractSignedById" TEXT,
ADD COLUMN     "parentalConsentAt" TIMESTAMP(3),
ADD COLUMN     "parentalConsentById" TEXT;

-- AddForeignKey
ALTER TABLE "Pilgrim" ADD CONSTRAINT "Pilgrim_contractSignedById_fkey" FOREIGN KEY ("contractSignedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Pilgrim" ADD CONSTRAINT "Pilgrim_parentalConsentById_fkey" FOREIGN KEY ("parentalConsentById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Same list as PILGRIM_DOCUMENTS in src/umrah/umrah-documents.ts
-- (db-guards.spec.ts compares them).
ALTER TABLE "AgencySettings" ADD CONSTRAINT "AgencySettings_pilgrimDocuments_check" CHECK ("pilgrimDocuments" <@ ARRAY[
  'passport', 'passport_scan', 'passport_validity', 'photo', 'vaccine', 'vaccine_scan', 'contract', 'parental_consent'
]::TEXT[]);
