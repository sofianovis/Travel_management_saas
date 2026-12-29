-- Roadmap step 14 (Umrah).
-- 1. Package and visa statuses become English keys, with a new 'rejected' visa.
-- 2. Places are sold as bookings (decided 2026-12-15): one payer, one number
--    (U-2026-0001), one balance, however many pilgrims. Payments move from
--    the pilgrim to the booking.
-- 3. Every pilgrim points to their own customer file, not the payer's. Names,
--    passports and birth dates are read from that file, so they are no longer
--    copied on the pilgrim. Someone without a file gets one.
-- 4. The price agreed at booking is stored on the pilgrim: changing a
--    package's price no longer changes what earlier pilgrims owe.
--
-- Payments typed by hand on the finance page for an unpaid place cannot be
-- told apart from other income, so they are not added to the new balances.

-- 1. English keys -----------------------------------------------------------

ALTER TABLE "UmrahPackage" DROP CONSTRAINT "UmrahPackage_status_check";
ALTER TABLE "Pilgrim" DROP CONSTRAINT "Pilgrim_visaStatus_check";

UPDATE "UmrahPackage" SET "status" = CASE "status"
  WHEN 'مسودة' THEN 'draft' WHEN 'مفتوح للتسجيل' THEN 'open' WHEN 'مغلق' THEN 'closed' WHEN 'مكتمل' THEN 'completed'
  ELSE "status" END;
UPDATE "Pilgrim" SET "visaStatus" = CASE "visaStatus"
  WHEN 'قيد المعالجة' THEN 'pending' WHEN 'جواز مستلم' THEN 'passport_received' WHEN 'في السفارة' THEN 'at_embassy'
  WHEN 'جاهزة' THEN 'ready' WHEN 'تم التسليم' THEN 'delivered'
  ELSE "visaStatus" END;

ALTER TABLE "UmrahPackage" ALTER COLUMN "status" SET DEFAULT 'draft';
ALTER TABLE "Pilgrim" ALTER COLUMN "visaStatus" SET DEFAULT 'pending';
ALTER TABLE "UmrahPackage" ADD CONSTRAINT "UmrahPackage_status_check"
  CHECK ("status" IN ('draft', 'open', 'closed', 'completed'));
ALTER TABLE "Pilgrim" ADD CONSTRAINT "Pilgrim_visaStatus_check"
  CHECK ("visaStatus" IN ('pending', 'passport_received', 'at_embassy', 'ready', 'delivered', 'rejected'));

-- 2. Booking numbers: one counter per kind of booking (B-…, U-…) -------------

ALTER TABLE "BookingCounter" ADD COLUMN "series" TEXT NOT NULL DEFAULT 'B';
ALTER TABLE "BookingCounter" ALTER COLUMN "series" DROP DEFAULT;
ALTER TABLE "BookingCounter" DROP CONSTRAINT "BookingCounter_pkey";
ALTER TABLE "BookingCounter" ADD CONSTRAINT "BookingCounter_pkey" PRIMARY KEY ("agencyId", "series", "year");

-- 3. Umrah bookings ----------------------------------------------------------

CREATE TABLE "UmrahBooking" (
    "id" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "agencyId" TEXT NOT NULL,
    "branchId" TEXT,
    "packageId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "paidAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "cancellationFees" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "paymentMethod" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" TEXT,

    CONSTRAINT "UmrahBooking_pkey" PRIMARY KEY ("id")
);
ALTER TABLE "UmrahBooking" ADD CONSTRAINT "UmrahBooking_paymentMethod_check"
  CHECK ("paymentMethod" IN ('Cash', 'CIB', 'BaridiMob', 'Bank Transfer', 'Cheque'));

ALTER TABLE "Pilgrim" ADD COLUMN "bookingId" TEXT;
ALTER TABLE "Pilgrim" ADD COLUMN "customerId" TEXT;
ALTER TABLE "Pilgrim" ADD COLUMN "price" DECIMAL(14,2);
ALTER TABLE "FinanceTransaction" ADD COLUMN "umrahBookingId" TEXT;

-- A pilgrim marked paid had paid the full price of that day. The others owe
-- the package's current price, as every page showed until now.
UPDATE "Pilgrim" p SET "price" = CASE
    WHEN p."pricePaid" > 0 THEN p."pricePaid"
    ELSE COALESCE(CASE p."roomType" WHEN 'quad' THEN k."priceQuad" WHEN 'triple' THEN k."priceTriple" ELSE k."priceDouble" END, 0)
  END
  FROM "UmrahPackage" k WHERE k."id" = p."packageId";

-- Own file, first choice: the payer, when the pilgrim carries the payer's name.
UPDATE "Pilgrim" p SET "customerId" = c."id"
  FROM "Customer" c WHERE c."id" = p."linkedCustomerId" AND btrim(c."name") = btrim(p."name");

-- Second choice: a file of the agency with the same name and either the same
-- passport or the payer's family, or the only file with that name.
UPDATE "Pilgrim" p SET "customerId" = best."customerId"
  FROM (
    SELECT DISTINCT ON (p2."id") p2."id" AS "pilgrimId", c."id" AS "customerId"
    FROM "Pilgrim" p2
    JOIN "UmrahPackage" k ON k."id" = p2."packageId"
    JOIN "Customer" c ON c."agencyId" = k."agencyId" AND btrim(c."name") = btrim(p2."name")
    LEFT JOIN "Customer" payer ON payer."id" = p2."linkedCustomerId"
    CROSS JOIN LATERAL (
      SELECT
        COALESCE(c."passport" = p2."passport", false) AS "samePassport",
        COALESCE(c."familyId" = COALESCE(payer."familyId", payer."id"), false) AS "sameFamily",
        (SELECT count(*) FROM "Customer" n WHERE n."agencyId" = c."agencyId" AND btrim(n."name") = btrim(c."name")) = 1 AS "onlyOne"
    ) m
    WHERE p2."customerId" IS NULL AND (m."samePassport" OR m."sameFamily" OR m."onlyOne")
    ORDER BY p2."id", m."samePassport" DESC, m."sameFamily" DESC, c."joined"
  ) best
  WHERE best."pilgrimId" = p."id";

-- Last: a new file from what the pilgrim carried, in the payer's family. The
-- new file takes the pilgrim's id, which makes the link below direct.
INSERT INTO "Customer" ("id", "agencyId", "branchId", "name", "dateOfBirth", "nationality", "passport", "familyId", "familyRelation")
  SELECT p."id", k."agencyId", k."branchId", p."name", p."dateOfBirth", p."nationality", p."passport",
    COALESCE(payer."familyId", payer."id"), CASE WHEN payer."id" IS NULL THEN NULL ELSE 'قريب' END
  FROM "Pilgrim" p
  JOIN "UmrahPackage" k ON k."id" = p."packageId"
  LEFT JOIN "Customer" payer ON payer."id" = p."linkedCustomerId"
  WHERE p."customerId" IS NULL;
-- The payer becomes the head of the family just started (same rule as the page).
UPDATE "Customer" c SET "familyId" = c."id", "familyRelation" = 'رب العائلة'
  FROM "Pilgrim" p WHERE p."customerId" IS NULL AND p."linkedCustomerId" = c."id" AND c."familyId" IS NULL;
UPDATE "Pilgrim" SET "customerId" = "id" WHERE "customerId" IS NULL;

-- Details typed on the manifest that the file does not have yet.
UPDATE "Customer" c SET
    "passport" = COALESCE(c."passport", p."passport"),
    "dateOfBirth" = COALESCE(c."dateOfBirth", p."dateOfBirth"),
    "nationality" = COALESCE(c."nationality", p."nationality")
  FROM "Pilgrim" p WHERE p."customerId" = c."id";

-- Nobody recorded as payer: the pilgrim pays for themselves.
UPDATE "Pilgrim" SET "linkedCustomerId" = "customerId" WHERE "linkedCustomerId" IS NULL;

-- The payments recorded for each pilgrim (one entry can name several).
CREATE TEMP TABLE "pilgrim_income" AS
  SELECT p."id" AS "pilgrimId", f."id" AS "entryId", f."createdAt", f."branchId", f."method"
  FROM "FinanceTransaction" f
  CROSS JOIN LATERAL unnest(string_to_array(f."ref", ',')) AS r(pid)
  JOIN "Pilgrim" p ON p."id" = btrim(r.pid)
  WHERE f."source" = 'umrah' AND f."ref" IS NOT NULL;

-- One booking per package and payer: a family's balance is one number.
-- Bookings never paid have no known date; they take the migration's.
WITH grouped AS (
  SELECT gen_random_uuid()::text AS "id", k."agencyId", p."packageId", p."linkedCustomerId" AS "customerId",
    sum(p."pricePaid") AS "paidAmount",
    COALESCE((array_agg(i."branchId") FILTER (WHERE i."branchId" IS NOT NULL))[1], k."branchId") AS "branchId",
    (array_agg(i."method" ORDER BY i."createdAt" DESC) FILTER (WHERE i."method" IS NOT NULL))[1] AS "paymentMethod",
    COALESCE(min(i."createdAt"), CURRENT_TIMESTAMP AT TIME ZONE 'UTC') AS "createdAt"
  FROM "Pilgrim" p
  JOIN "UmrahPackage" k ON k."id" = p."packageId"
  LEFT JOIN LATERAL (
    SELECT "branchId", "method", "createdAt" FROM "pilgrim_income" WHERE "pilgrimId" = p."id" ORDER BY "createdAt" LIMIT 1
  ) i ON true
  GROUP BY k."agencyId", k."branchId", p."packageId", p."linkedCustomerId"
), numbered AS (
  SELECT *, row_number() OVER (PARTITION BY "agencyId", y ORDER BY "createdAt", "id") AS n
  FROM (SELECT *, EXTRACT(YEAR FROM "createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Africa/Algiers')::int AS y FROM grouped) g
)
INSERT INTO "UmrahBooking" ("id", "reference", "agencyId", "branchId", "packageId", "customerId", "paidAmount", "paymentMethod", "createdAt")
  SELECT "id", 'U-' || y || '-' || lpad(n::text, GREATEST(4, length(n::text)), '0'), "agencyId", "branchId", "packageId", "customerId",
    "paidAmount", "paymentMethod", "createdAt"
  FROM numbered;

INSERT INTO "BookingCounter" ("agencyId", "series", "year", "lastNumber")
  SELECT "agencyId", 'U', split_part("reference", '-', 2)::int, count(*)::int FROM "UmrahBooking" GROUP BY 1, 3;

UPDATE "Pilgrim" p SET "bookingId" = b."id"
  FROM "UmrahBooking" b WHERE b."packageId" = p."packageId" AND b."customerId" = p."linkedCustomerId";
UPDATE "FinanceTransaction" f SET "umrahBookingId" = p."bookingId"
  FROM "pilgrim_income" i JOIN "Pilgrim" p ON p."id" = i."pilgrimId" WHERE i."entryId" = f."id";
DROP TABLE "pilgrim_income";

-- 4. Old columns, links and indexes ------------------------------------------

DROP INDEX "Pilgrim_linkedCustomerId_idx";
ALTER TABLE "Pilgrim" DROP CONSTRAINT "Pilgrim_linkedCustomerId_fkey";
ALTER TABLE "Pilgrim"
  DROP COLUMN "linkedCustomerId", DROP COLUMN "name", DROP COLUMN "dateOfBirth",
  DROP COLUMN "nationality", DROP COLUMN "passport", DROP COLUMN "pricePaid",
  ALTER COLUMN "bookingId" SET NOT NULL, ALTER COLUMN "customerId" SET NOT NULL, ALTER COLUMN "price" SET NOT NULL;

ALTER TABLE "UmrahBooking" ADD CONSTRAINT "UmrahBooking_agencyId_fkey"
  FOREIGN KEY ("agencyId") REFERENCES "Agency"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "UmrahBooking" ADD CONSTRAINT "UmrahBooking_branchId_fkey"
  FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "UmrahBooking" ADD CONSTRAINT "UmrahBooking_packageId_fkey"
  FOREIGN KEY ("packageId") REFERENCES "UmrahPackage"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "UmrahBooking" ADD CONSTRAINT "UmrahBooking_createdById_fkey"
  FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Pilgrim" ADD CONSTRAINT "Pilgrim_bookingId_fkey"
  FOREIGN KEY ("bookingId") REFERENCES "UmrahBooking"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FinanceTransaction" ADD CONSTRAINT "FinanceTransaction_umrahBookingId_fkey"
  FOREIGN KEY ("umrahBookingId") REFERENCES "UmrahBooking"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- A customer with Umrah history cannot be deleted. Checked when the
-- transaction ends, not row by row: deleting a whole agency removes its
-- customers and its bookings together, in no particular order.
ALTER TABLE "UmrahBooking" ADD CONSTRAINT "UmrahBooking_customerId_fkey"
  FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE NO ACTION ON UPDATE CASCADE DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE "Pilgrim" ADD CONSTRAINT "Pilgrim_customerId_fkey"
  FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE NO ACTION ON UPDATE CASCADE DEFERRABLE INITIALLY DEFERRED;

CREATE UNIQUE INDEX "UmrahBooking_agencyId_reference_key" ON "UmrahBooking"("agencyId", "reference");
CREATE INDEX "UmrahBooking_packageId_idx" ON "UmrahBooking"("packageId");
CREATE INDEX "UmrahBooking_customerId_idx" ON "UmrahBooking"("customerId");
CREATE INDEX "UmrahBooking_createdById_idx" ON "UmrahBooking"("createdById");
CREATE INDEX "Pilgrim_bookingId_idx" ON "Pilgrim"("bookingId");
CREATE INDEX "Pilgrim_customerId_idx" ON "Pilgrim"("customerId");
CREATE INDEX "FinanceTransaction_umrahBookingId_idx" ON "FinanceTransaction"("umrahBookingId");
-- The paged list: one agency, by departure.
CREATE INDEX "UmrahPackage_agencyId_departure_idx" ON "UmrahPackage"("agencyId", "departure");
