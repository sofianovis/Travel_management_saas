-- The guide's phone numbers, printed on the pilgrims' badges (phase 2, piece 8,
-- step A). Two columns, not one: "05..." is a mobile number in Algeria and in
-- Saudi Arabia alike, so the country has to be known to call it.

-- AlterTable
ALTER TABLE "UmrahPackage" ADD COLUMN "guidePhone" TEXT,
ADD COLUMN "guidePhoneSaudi" TEXT;
