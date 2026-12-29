-- Roadmap step 14 (bookings).
-- 1. Coded values become English keys; the page shows Arabic labels from one
--    map (frontend/src/lib/labels.ts). The payment method uses the same keys
--    as the finance ledger, so no translation is needed between the two.
--    'قيد المعالجة' (the old default, never offered by the page) joins 'pending'.
-- 2. Each booking gets a readable number per agency and year: B-2026-0001.
--    Existing bookings are numbered in the order they were made.
-- 3. createdById records who made a booking (unknown for existing ones).
-- The CHECKs are dropped first so the rewrites are not refused, then re-added
-- with exactly the new values (db-guards.spec.ts checks them).

ALTER TABLE "GeneralBooking" DROP CONSTRAINT "GeneralBooking_type_check";
ALTER TABLE "GeneralBooking" DROP CONSTRAINT "GeneralBooking_status_check";
ALTER TABLE "GeneralBooking" DROP CONSTRAINT "GeneralBooking_paymentStatus_check";
ALTER TABLE "GeneralBooking" DROP CONSTRAINT "GeneralBooking_paymentMethod_check";

UPDATE "GeneralBooking" SET
  "type" = CASE "type"
    WHEN 'طيران' THEN 'flight' WHEN 'فندق' THEN 'hotel' WHEN 'فيزا' THEN 'visa' WHEN 'نقل' THEN 'transport'
    ELSE "type" END,
  "status" = CASE "status"
    WHEN 'مؤكد' THEN 'confirmed' WHEN 'قيد الانتظار' THEN 'pending' WHEN 'قيد المعالجة' THEN 'pending' WHEN 'ملغى' THEN 'cancelled'
    ELSE "status" END,
  "paymentStatus" = CASE "paymentStatus"
    WHEN 'غير مدفوع' THEN 'unpaid' WHEN 'مدفوع جزئياً' THEN 'partial' WHEN 'مدفوع بالكامل' THEN 'paid'
    ELSE "paymentStatus" END,
  "paymentMethod" = CASE "paymentMethod"
    WHEN 'نقداً' THEN 'Cash' WHEN 'تحويل بنكي' THEN 'Bank Transfer' WHEN 'بريدي موب' THEN 'BaridiMob' WHEN 'شيك' THEN 'Cheque'
    ELSE "paymentMethod" END;

ALTER TABLE "GeneralBooking" ALTER COLUMN "status" SET DEFAULT 'pending';
ALTER TABLE "GeneralBooking" ALTER COLUMN "paymentStatus" SET DEFAULT 'unpaid';

ALTER TABLE "GeneralBooking" ADD CONSTRAINT "GeneralBooking_type_check"
  CHECK ("type" IN ('flight', 'hotel', 'visa', 'transport'));
ALTER TABLE "GeneralBooking" ADD CONSTRAINT "GeneralBooking_status_check"
  CHECK ("status" IN ('confirmed', 'pending', 'cancelled'));
ALTER TABLE "GeneralBooking" ADD CONSTRAINT "GeneralBooking_paymentStatus_check"
  CHECK ("paymentStatus" IN ('unpaid', 'partial', 'paid'));
ALTER TABLE "GeneralBooking" ADD CONSTRAINT "GeneralBooking_paymentMethod_check"
  CHECK ("paymentMethod" IN ('Cash', 'CIB', 'BaridiMob', 'Bank Transfer', 'Cheque'));

-- Booking numbers. The counter row is locked while a booking is inserted, so
-- two bookings saved at the same moment can never share a number.
CREATE TABLE "BookingCounter" (
    "agencyId" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "lastNumber" INTEGER NOT NULL,

    CONSTRAINT "BookingCounter_pkey" PRIMARY KEY ("agencyId","year")
);
ALTER TABLE "BookingCounter" ADD CONSTRAINT "BookingCounter_agencyId_fkey"
  FOREIGN KEY ("agencyId") REFERENCES "Agency"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "GeneralBooking" ADD COLUMN "reference" TEXT;

-- createdAt is stored in UTC; the year is the one in Algiers.
WITH numbered AS (
  SELECT "id", y, row_number() OVER (PARTITION BY "agencyId", y ORDER BY "createdAt", "id") AS n
  FROM (
    SELECT "id", "agencyId", "createdAt",
      EXTRACT(YEAR FROM "createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Africa/Algiers')::int AS y
    FROM "GeneralBooking"
  ) b
)
UPDATE "GeneralBooking" g
  SET "reference" = 'B-' || numbered.y || '-' || lpad(numbered.n::text, GREATEST(4, length(numbered.n::text)), '0')
  FROM numbered WHERE numbered."id" = g."id";

INSERT INTO "BookingCounter" ("agencyId", "year", "lastNumber")
  SELECT "agencyId", split_part("reference", '-', 2)::int, count(*)::int FROM "GeneralBooking" GROUP BY 1, 2;

ALTER TABLE "GeneralBooking" ALTER COLUMN "reference" SET NOT NULL;
CREATE UNIQUE INDEX "GeneralBooking_agencyId_reference_key" ON "GeneralBooking"("agencyId", "reference");

-- Who made the booking; kept empty if that user is deleted.
ALTER TABLE "GeneralBooking" ADD COLUMN "createdById" TEXT;
ALTER TABLE "GeneralBooking" ADD CONSTRAINT "GeneralBooking_createdById_fkey"
  FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "GeneralBooking_createdById_idx" ON "GeneralBooking"("createdById");

-- The paged list: one agency, newest first.
CREATE INDEX "GeneralBooking_agencyId_createdAt_idx" ON "GeneralBooking"("agencyId", "createdAt");
