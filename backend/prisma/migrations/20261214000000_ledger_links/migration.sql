-- Step 9 (audit B3, B4): every finance entry says where it comes from, and
-- automatic booking entries point at their booking with a real foreign key
-- (they used to be found by the "TRX-<booking id>" naming convention).
--   source = 'manual'  entered on the finance page (editable there)
--            'booking' payment / adjustment / refund of a general booking
--            'umrah'   payment / refund of Umrah pilgrims
-- Automatic entries are written only by LedgerService.

-- AlterTable
ALTER TABLE "FinanceTransaction" ADD COLUMN     "bookingId" TEXT,
ADD COLUMN     "source" TEXT NOT NULL DEFAULT 'manual';

-- CreateIndex
CREATE INDEX "FinanceTransaction_bookingId_idx" ON "FinanceTransaction"("bookingId");

-- AddForeignKey
ALTER TABLE "FinanceTransaction" ADD CONSTRAINT "FinanceTransaction_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "GeneralBooking"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Backfill. Automatic entries are recognised by what the code wrote: the
-- booking payment id "TRX-<booking id>" and the fixed Umrah note prefixes.
UPDATE "FinanceTransaction" t
   SET "source" = 'booking', "bookingId" = b.id
  FROM "GeneralBooking" b
 WHERE t.id = 'TRX-' || b.id AND t.ref = b.id AND t."agencyId" = b."agencyId";

UPDATE "FinanceTransaction"
   SET "source" = 'umrah'
 WHERE "source" = 'manual'
   AND ("notes" LIKE 'حجز مجموعة عمرة%' OR "notes" LIKE 'دفعة معتمر:%' OR "notes" LIKE 'استرجاع أموال إلغاء حجز المعتمر%');

ALTER TABLE "FinanceTransaction" ADD CONSTRAINT "FinanceTransaction_source_check"
  CHECK ("source" IN ('manual', 'booking', 'umrah'));
