-- Roadmap step 14 (finance).
-- 1. Type, status and category become English keys; the page shows Arabic
--    labels. Bookings, Umrah and the finance form named the same income
--    differently ('مبيعات فندق' / 'مبيعات فنادق'): they now share one key, so
--    the report adds them up. A category outside the known list becomes
--    "other" and its name is kept at the start of the notes.
--    'منجز' (written by refunds) was one more word for confirmed.
-- 2. A cheque received stays 'pending' until it is cleared or bounces, and a
--    wrong entry is 'voided' with a reason instead of deleted (decided
--    2026-12-16). "countedOn" is the day the money counts in totals.
--    Cheques recorded before this migration already counted and stay so.
-- 3. Each entry gets a voucher number per agency and year (F-2026-0001), in
--    the order they were recorded, and the user who recorded it (unknown for
--    existing entries).

-- 1. English keys -----------------------------------------------------------

ALTER TABLE "FinanceTransaction" DROP CONSTRAINT "FinanceTransaction_type_check";
ALTER TABLE "FinanceTransaction" DROP CONSTRAINT "FinanceTransaction_status_check";

UPDATE "FinanceTransaction" SET
  "type" = CASE "type" WHEN 'دخل' THEN 'income' WHEN 'مصروف' THEN 'expense' ELSE "type" END,
  "status" = CASE "status"
    WHEN 'مؤكد' THEN 'confirmed' WHEN 'منجز' THEN 'confirmed' WHEN 'قيد المراجعة' THEN 'pending'
    ELSE "status" END;

WITH mapped AS (
  SELECT "id", CASE
    WHEN "type" = 'income' THEN CASE "category"
      WHEN 'مبيعات طيران' THEN 'flight_sales'
      WHEN 'مبيعات فندق' THEN 'hotel_sales' WHEN 'مبيعات فنادق' THEN 'hotel_sales'
      WHEN 'مبيعات فيزا' THEN 'visa_sales' WHEN 'خدمات تأشيرة' THEN 'visa_sales'
      WHEN 'مبيعات نقل' THEN 'transport_sales'
      WHEN 'مبيعات عمرة' THEN 'umrah_sales' WHEN 'برامج عمرة' THEN 'umrah_sales'
      END
    ELSE CASE "category"
      WHEN 'مدفوعات للموردين' THEN 'supplier_payments'
      WHEN 'مصاريف تشغيلية' THEN 'operating_costs'
      WHEN 'رواتب وأجور' THEN 'salaries'
      WHEN 'تسويق وإعلانات' THEN 'marketing'
      WHEN 'إرجاع أموال' THEN 'refunds'
      END
    END AS key
  FROM "FinanceTransaction"
)
UPDATE "FinanceTransaction" f SET
  "category" = COALESCE(mapped.key, CASE f."type" WHEN 'income' THEN 'other_income' ELSE 'other_expense' END),
  "notes" = CASE WHEN mapped.key IS NULL AND f."category" <> 'أخرى'
    THEN concat_ws(' - ', f."category", NULLIF(f."notes", '')) ELSE f."notes" END
  FROM mapped WHERE mapped."id" = f."id";

ALTER TABLE "FinanceTransaction" ALTER COLUMN "status" SET DEFAULT 'confirmed';
ALTER TABLE "FinanceTransaction" ADD CONSTRAINT "FinanceTransaction_type_check"
  CHECK ("type" IN ('income', 'expense'));
ALTER TABLE "FinanceTransaction" ADD CONSTRAINT "FinanceTransaction_status_check"
  CHECK ("status" IN ('confirmed', 'pending', 'bounced', 'voided'));
ALTER TABLE "FinanceTransaction" ADD CONSTRAINT "FinanceTransaction_category_check"
  CHECK ("category" IN ('flight_sales', 'hotel_sales', 'visa_sales', 'transport_sales', 'umrah_sales', 'other_income', 'supplier_payments', 'operating_costs', 'salaries', 'marketing', 'refunds', 'other_expense'));

-- 2. Clearing and voiding ---------------------------------------------------

ALTER TABLE "FinanceTransaction"
  ADD COLUMN "countedOn" DATE,
  ADD COLUMN "statusChangedAt" TIMESTAMP(3),
  ADD COLUMN "statusChangedById" TEXT,
  ADD COLUMN "statusNote" TEXT;
UPDATE "FinanceTransaction" SET "countedOn" = "date" WHERE "status" = 'confirmed';

ALTER TABLE "FinanceTransaction" ADD CONSTRAINT "FinanceTransaction_statusChangedById_fkey"
  FOREIGN KEY ("statusChangedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "FinanceTransaction_statusChangedById_idx" ON "FinanceTransaction"("statusChangedById");
CREATE INDEX "FinanceTransaction_agencyId_countedOn_idx" ON "FinanceTransaction"("agencyId", "countedOn");

-- 3. Voucher numbers and who recorded the entry ------------------------------

ALTER TABLE "FinanceTransaction" ADD COLUMN "reference" TEXT, ADD COLUMN "createdById" TEXT;

-- createdAt is stored in UTC; the year is the one in Algiers.
WITH numbered AS (
  SELECT "id", y, row_number() OVER (PARTITION BY "agencyId", y ORDER BY "createdAt", "id") AS n
  FROM (
    SELECT "id", "agencyId", "createdAt",
      EXTRACT(YEAR FROM "createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Africa/Algiers')::int AS y
    FROM "FinanceTransaction"
  ) t
)
UPDATE "FinanceTransaction" f
  SET "reference" = 'F-' || numbered.y || '-' || lpad(numbered.n::text, GREATEST(4, length(numbered.n::text)), '0')
  FROM numbered WHERE numbered."id" = f."id";

INSERT INTO "BookingCounter" ("agencyId", "series", "year", "lastNumber")
  SELECT "agencyId", 'F', split_part("reference", '-', 2)::int, count(*)::int FROM "FinanceTransaction" GROUP BY 1, 3;

ALTER TABLE "FinanceTransaction" ALTER COLUMN "reference" SET NOT NULL;
CREATE UNIQUE INDEX "FinanceTransaction_agencyId_reference_key" ON "FinanceTransaction"("agencyId", "reference");

ALTER TABLE "FinanceTransaction" ADD CONSTRAINT "FinanceTransaction_createdById_fkey"
  FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "FinanceTransaction_createdById_idx" ON "FinanceTransaction"("createdById");
