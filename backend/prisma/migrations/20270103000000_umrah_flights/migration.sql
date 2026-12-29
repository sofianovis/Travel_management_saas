-- Umrah: flights with their stops and seats (phase 2, piece 3, step A).
--
-- * A flight is entered once, there and back; one or more programmes travel on
--   it and share its seats.
-- * UmrahPackage.flight held the airline's name: it is renamed, nothing is lost.
-- * Programmes already there have no flight: their typed dates and airports stay.

-- AlterTable
ALTER TABLE "UmrahPackage" RENAME COLUMN "flight" TO "airline";
ALTER TABLE "UmrahPackage" ADD COLUMN     "flightId" TEXT;

-- CreateTable
CREATE TABLE "UmrahFlight" (
    "id" TEXT NOT NULL,
    "agencyId" TEXT NOT NULL,
    "seats" INTEGER,
    "notes" TEXT,
    "departure" DATE NOT NULL,
    "returnDate" DATE NOT NULL,
    "season" INTEGER NOT NULL,

    CONSTRAINT "UmrahFlight_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UmrahFlightLeg" (
    "flightId" TEXT NOT NULL,
    "direction" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "airline" TEXT,
    "number" TEXT,
    "origin" TEXT NOT NULL,
    "destination" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "departureTime" TEXT,
    "arrivalTime" TEXT,
    "arrivalDays" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "UmrahFlightLeg_pkey" PRIMARY KEY ("flightId","direction","position")
);

-- CreateIndex
CREATE INDEX "UmrahFlight_agencyId_season_idx" ON "UmrahFlight"("agencyId", "season");

-- CreateIndex
CREATE INDEX "UmrahFlight_agencyId_departure_idx" ON "UmrahFlight"("agencyId", "departure");

-- CreateIndex
CREATE INDEX "UmrahPackage_flightId_idx" ON "UmrahPackage"("flightId");

-- AddForeignKey
-- A flight in use cannot be deleted. Checked when the transaction ends, so
-- deleting an agency can remove its flights and its programmes in any order.
ALTER TABLE "UmrahPackage" ADD CONSTRAINT "UmrahPackage_flightId_fkey" FOREIGN KEY ("flightId") REFERENCES "UmrahFlight"("id") ON DELETE NO ACTION ON UPDATE CASCADE DEFERRABLE INITIALLY DEFERRED;

-- AddForeignKey
ALTER TABLE "UmrahFlight" ADD CONSTRAINT "UmrahFlight_agencyId_fkey" FOREIGN KEY ("agencyId") REFERENCES "Agency"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UmrahFlightLeg" ADD CONSTRAINT "UmrahFlightLeg_flightId_fkey" FOREIGN KEY ("flightId") REFERENCES "UmrahFlight"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Same lists and limits as src/umrah/dto/umrah-flight.dto.ts and
-- src/umrah/umrah-season.ts (db-guards.spec.ts compares them).
ALTER TABLE "UmrahFlight" ADD CONSTRAINT "UmrahFlight_seats_check" CHECK ("seats" BETWEEN 1 AND 1000);
ALTER TABLE "UmrahFlight" ADD CONSTRAINT "UmrahFlight_season_check" CHECK ("season" BETWEEN 1400 AND 1500);
ALTER TABLE "UmrahFlightLeg" ADD CONSTRAINT "UmrahFlightLeg_direction_check" CHECK ("direction" IN ('outbound', 'return'));
ALTER TABLE "UmrahFlightLeg" ADD CONSTRAINT "UmrahFlightLeg_position_check" CHECK ("position" BETWEEN 0 AND 3);
ALTER TABLE "UmrahFlightLeg" ADD CONSTRAINT "UmrahFlightLeg_arrivalDays_check" CHECK ("arrivalDays" BETWEEN 0 AND 2);
ALTER TABLE "UmrahFlightLeg" ADD CONSTRAINT "UmrahFlightLeg_departureTime_check" CHECK ("departureTime" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');
ALTER TABLE "UmrahFlightLeg" ADD CONSTRAINT "UmrahFlightLeg_arrivalTime_check" CHECK ("arrivalTime" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');
