-- Umrah: season, hotel stays, programme day by day, what is included
-- (phase 2, piece 2, step B).
--
-- * Each programme belongs to a season, a Hijri year. Today's programmes take
--   the season of their departure; one without a date takes the current season.
-- * The Makkah and Madinah hotels become a programme's first two stays. Their
--   dates, nights, distance and meals are not known: staff fill them in.
-- * The days and the included / not included lists start empty.

-- CreateTable
CREATE TABLE "UmrahStay" (
    "id" TEXT NOT NULL,
    "packageId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "city" TEXT NOT NULL,
    "otherCity" TEXT,
    "hotel" TEXT,
    "arrival" DATE,
    "nights" INTEGER,
    "distance" INTEGER,
    "meals" TEXT,

    CONSTRAINT "UmrahStay_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UmrahDay" (
    "packageId" TEXT NOT NULL,
    "day" INTEGER NOT NULL,
    "details" TEXT NOT NULL,

    CONSTRAINT "UmrahDay_pkey" PRIMARY KEY ("packageId","day")
);

-- CreateIndex
CREATE INDEX "UmrahStay_packageId_position_idx" ON "UmrahStay"("packageId", "position");

-- AddForeignKey
ALTER TABLE "UmrahStay" ADD CONSTRAINT "UmrahStay_packageId_fkey" FOREIGN KEY ("packageId") REFERENCES "UmrahPackage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UmrahDay" ADD CONSTRAINT "UmrahDay_packageId_fkey" FOREIGN KEY ("packageId") REFERENCES "UmrahPackage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- The hotels are copied before their columns go. Makkah first, unless it has none.
INSERT INTO "UmrahStay" ("id", "packageId", "position", "city", "hotel")
SELECT gen_random_uuid()::text, "packageId", row_number() OVER (PARTITION BY "packageId" ORDER BY "rank") - 1, "city", "hotel"
FROM (
    SELECT "id" AS "packageId", 1 AS "rank", 'makkah' AS "city", btrim("makkahHotel") AS "hotel" FROM "UmrahPackage"
    UNION ALL
    SELECT "id", 2, 'madinah', btrim("madinahHotel") FROM "UmrahPackage"
) AS "hotels"
WHERE "hotel" <> '';

-- AlterTable
ALTER TABLE "UmrahPackage" DROP COLUMN "madinahHotel",
DROP COLUMN "makkahHotel",
ADD COLUMN     "excluded" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "included" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "season" INTEGER;

-- A season opens on 14 Dhu al-Hijjah of the year before (Umm al-Qura calendar),
-- as in seasonOf (src/umrah/umrah-season.ts), which gave these days.
UPDATE "UmrahPackage" AS p SET "season" = COALESCE(
    (SELECT max(s."season") FROM (VALUES
        (1440, DATE '2018-08-25'), (1441, DATE '2019-08-15'), (1442, DATE '2020-08-04'), (1443, DATE '2021-07-24'),
        (1444, DATE '2022-07-13'), (1445, DATE '2023-07-02'), (1446, DATE '2024-06-20'), (1447, DATE '2025-06-10'),
        (1448, DATE '2026-05-31'), (1449, DATE '2027-05-20'), (1450, DATE '2028-05-09'), (1451, DATE '2029-04-28'),
        (1452, DATE '2030-04-17'), (1453, DATE '2031-04-06'), (1454, DATE '2032-03-26'), (1455, DATE '2033-03-16')
    ) AS s("season", "opens") WHERE s."opens" <= COALESCE(p."departure", CURRENT_DATE)),
    1440
);
ALTER TABLE "UmrahPackage" ALTER COLUMN "season" SET NOT NULL;

-- CreateIndex
CREATE INDEX "UmrahPackage_agencyId_season_idx" ON "UmrahPackage"("agencyId", "season");

-- Same lists and limits as src/umrah/dto/umrah.dto.ts and src/umrah/umrah-season.ts
-- (db-guards.spec.ts compares them).
ALTER TABLE "UmrahPackage" ADD CONSTRAINT "UmrahPackage_season_check" CHECK ("season" BETWEEN 1400 AND 1500);
ALTER TABLE "UmrahStay" ADD CONSTRAINT "UmrahStay_city_check" CHECK ("city" IN ('makkah', 'madinah', 'jeddah', 'other'));
ALTER TABLE "UmrahStay" ADD CONSTRAINT "UmrahStay_meals_check" CHECK ("meals" IN ('none', 'breakfast', 'half_board', 'full_board'));
ALTER TABLE "UmrahStay" ADD CONSTRAINT "UmrahStay_nights_check" CHECK ("nights" BETWEEN 1 AND 90);
ALTER TABLE "UmrahStay" ADD CONSTRAINT "UmrahStay_distance_check" CHECK ("distance" BETWEEN 0 AND 50000);
ALTER TABLE "UmrahDay" ADD CONSTRAINT "UmrahDay_day_check" CHECK ("day" BETWEEN 1 AND 90);
-- Another city has a name; the known ones need none.
ALTER TABLE "UmrahStay" ADD CONSTRAINT "UmrahStay_otherCity_check" CHECK (("city" = 'other') = ("otherCity" IS NOT NULL));
