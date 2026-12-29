-- Umrah: room types, children and infants (phase 2, piece 2, step A).
--
-- * Single and five-person rooms.
-- * Each pilgrim is an adult, a child with a bed, a child without a bed or an
--   infant: it decides their price, seat and bed. Everyone already registered
--   becomes an adult; staff correct the children.
-- * The hotel cost is entered per room type. The single cost of today's
--   programmes is copied to the three room types they could sell, so no
--   expected profit changes. An infant has its own flight cost.
-- * The age under which a traveller is proposed as a child is set per agency.

-- AlterTable
ALTER TABLE "AgencySettings" ADD COLUMN     "childAgeLimit" INTEGER NOT NULL DEFAULT 12;

-- AlterTable
ALTER TABLE "UmrahPackage" ADD COLUMN     "costFlightInfant" DECIMAL(14,2),
ADD COLUMN     "costHotelDouble" DECIMAL(14,2),
ADD COLUMN     "costHotelQuad" DECIMAL(14,2),
ADD COLUMN     "costHotelQuint" DECIMAL(14,2),
ADD COLUMN     "costHotelSingle" DECIMAL(14,2),
ADD COLUMN     "costHotelTriple" DECIMAL(14,2),
ADD COLUMN     "priceChildBed" DECIMAL(14,2),
ADD COLUMN     "priceChildNoBed" DECIMAL(14,2),
ADD COLUMN     "priceInfant" DECIMAL(14,2),
ADD COLUMN     "priceQuint" DECIMAL(14,2),
ADD COLUMN     "priceSingle" DECIMAL(14,2);

-- Copied before the old column goes.
UPDATE "UmrahPackage" SET "costHotelQuad" = "costHotel", "costHotelTriple" = "costHotel", "costHotelDouble" = "costHotel";
ALTER TABLE "UmrahPackage" DROP COLUMN "costHotel";

-- AlterTable
ALTER TABLE "Pilgrim" ADD COLUMN     "kind" TEXT NOT NULL DEFAULT 'adult';

-- Same lists as PILGRIM_KINDS and ROOM_TYPES (src/umrah/dto/umrah.dto.ts; db-guards.spec.ts compares them).
ALTER TABLE "Pilgrim" ADD CONSTRAINT "Pilgrim_kind_check" CHECK ("kind" IN ('adult', 'child_bed', 'child_no_bed', 'infant'));
ALTER TABLE "Pilgrim" DROP CONSTRAINT "Pilgrim_roomType_check";
ALTER TABLE "Pilgrim" ADD CONSTRAINT "Pilgrim_roomType_check" CHECK ("roomType" IN ('quint', 'quad', 'triple', 'double', 'single'));

-- An infant is under 2, so a child's limit starts above it.
ALTER TABLE "AgencySettings" ADD CONSTRAINT "AgencySettings_childAgeLimit_check" CHECK ("childAgeLimit" BETWEEN 3 AND 18);
