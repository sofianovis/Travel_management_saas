-- Step 8: drop the base64 / file-name columns replaced by private file storage
-- in step 7. Their images were copied into StoredFile beforehand
-- (npm run files:migrate-inline); what remained was empty strings and one
-- booking file name whose file no longer existed.

-- AlterTable
ALTER TABLE "AgencySettings" DROP COLUMN "logoUrl";

-- AlterTable
ALTER TABLE "Customer" DROP COLUMN "passportImageData",
DROP COLUMN "passportImageName",
DROP COLUMN "personalPhotoData",
DROP COLUMN "personalPhotoName";

-- AlterTable
ALTER TABLE "GeneralBooking" DROP COLUMN "attachments";

