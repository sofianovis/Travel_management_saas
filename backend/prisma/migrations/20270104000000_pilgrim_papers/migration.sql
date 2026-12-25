-- Pilgrim file: papers and identity (phase 2, piece 4, step A).
--
-- * What Umrah and Hajj files ask for besides the passport: the father's and
--   grandfather's names in both alphabets, the profession, the commune, and a
--   relative to call during the trip.
-- * A passport being renewed is marked, with the day the new one is expected.
-- * The vaccine against meningitis: its date, its kind (which decides how long
--   it is valid) and a scan of the certificate.
--
-- Every column is new and empty: no existing customer changes.

-- AlterTable
ALTER TABLE "Customer" ADD COLUMN     "commune" TEXT,
ADD COLUMN     "contactName" TEXT,
ADD COLUMN     "contactPhone" TEXT,
ADD COLUMN     "fatherName" TEXT,
ADD COLUMN     "fatherNameLatin" TEXT,
ADD COLUMN     "grandfatherName" TEXT,
ADD COLUMN     "grandfatherNameLatin" TEXT,
ADD COLUMN     "meningitisDate" DATE,
ADD COLUMN     "meningitisFileId" TEXT,
ADD COLUMN     "meningitisType" TEXT,
ADD COLUMN     "passportExpected" DATE,
ADD COLUMN     "passportRenewing" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "profession" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Customer_meningitisFileId_key" ON "Customer"("meningitisFileId");

-- AddForeignKey
ALTER TABLE "Customer" ADD CONSTRAINT "Customer_meningitisFileId_fkey" FOREIGN KEY ("meningitisFileId") REFERENCES "StoredFile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Same lists as MENINGITIS_TYPES in src/customers/dto/customer.dto.ts and
-- FILE_PURPOSES in src/files/file-types.ts (db-guards.spec.ts compares them).
ALTER TABLE "Customer" ADD CONSTRAINT "Customer_meningitisType_check" CHECK ("meningitisType" IN ('conjugate', 'polysaccharide'));
ALTER TABLE "StoredFile" DROP CONSTRAINT "StoredFile_purpose_check";
ALTER TABLE "StoredFile" ADD CONSTRAINT "StoredFile_purpose_check" CHECK ("purpose" IN ('customer_photo', 'customer_passport', 'customer_vaccine', 'booking_attachment', 'agency_logo'));

-- A date for the new passport only makes sense while one is expected.
ALTER TABLE "Customer" ADD CONSTRAINT "Customer_passportExpected_check" CHECK ("passportExpected" IS NULL OR "passportRenewing");
