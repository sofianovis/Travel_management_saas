-- The first steps of a new agency (interface audit, piece 7, step C; docs/WORDS_AND_LOOK.md).
--
-- The home page of a new agency lists what to do first, until its admin puts
-- the list away. Agencies that already have a booking are past that: they
-- never see it.

ALTER TABLE "AgencySettings" ADD COLUMN "firstStepsHidden" BOOLEAN NOT NULL DEFAULT false;

UPDATE "AgencySettings" AS s SET "firstStepsHidden" = true
WHERE EXISTS (SELECT 1 FROM "GeneralBooking" b WHERE b."agencyId" = s."agencyId")
   OR EXISTS (SELECT 1 FROM "UmrahBooking" b WHERE b."agencyId" = s."agencyId");
