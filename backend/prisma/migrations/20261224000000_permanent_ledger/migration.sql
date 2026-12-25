-- The money journal cannot be rewritten (phase 1, piece 1).
--
-- Until now only the API protected it. From here the database refuses too,
-- whatever the program or the person writing to it. A wrong entry is voided,
-- which keeps it in the list with its reason.

-- 1. What has journal entries stays. An agency is suspended instead, and a
--    booking cancelled; before, deleting an agency took its journal with it,
--    and deleting a booking left entries that no longer said what they paid.
--    (Bookings deleted before this migration keep their entries, without a link.)
ALTER TABLE "FinanceTransaction" DROP CONSTRAINT "FinanceTransaction_agencyId_fkey";
ALTER TABLE "FinanceTransaction" ADD CONSTRAINT "FinanceTransaction_agencyId_fkey"
  FOREIGN KEY ("agencyId") REFERENCES "Agency"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FinanceTransaction" DROP CONSTRAINT "FinanceTransaction_bookingId_fkey";
ALTER TABLE "FinanceTransaction" ADD CONSTRAINT "FinanceTransaction_bookingId_fkey"
  FOREIGN KEY ("bookingId") REFERENCES "GeneralBooking"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FinanceTransaction" DROP CONSTRAINT "FinanceTransaction_umrahBookingId_fkey";
ALTER TABLE "FinanceTransaction" ADD CONSTRAINT "FinanceTransaction_umrahBookingId_fkey"
  FOREIGN KEY ("umrahBookingId") REFERENCES "UmrahBooking"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- 2. An entry is never deleted, and what it says happened never changes. Its
--    description (category, ref, notes, supplier, customer) can be corrected,
--    and its status moves forward only.
CREATE FUNCTION "protect_finance_transaction"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Journal entry % cannot be deleted: void it instead', OLD."reference"
      USING ERRCODE = 'restrict_violation';
  END IF;

  IF ROW(NEW."id", NEW."agencyId", NEW."reference", NEW."type", NEW."amount", NEW."cost", NEW."method", NEW."date",
         NEW."source", NEW."bookingId", NEW."umrahBookingId", NEW."createdAt")
     IS DISTINCT FROM
     ROW(OLD."id", OLD."agencyId", OLD."reference", OLD."type", OLD."amount", OLD."cost", OLD."method", OLD."date",
         OLD."source", OLD."bookingId", OLD."umrahBookingId", OLD."createdAt") THEN
    RAISE EXCEPTION 'Journal entry %: its amount, type, method, date, number and booking cannot change', OLD."reference"
      USING ERRCODE = 'restrict_violation';
  END IF;

  IF NEW."status" = OLD."status" THEN
    -- The day it counts in totals moves only together with its status.
    IF NEW."countedOn" IS DISTINCT FROM OLD."countedOn" THEN
      RAISE EXCEPTION 'Journal entry %: the day it counts cannot change', OLD."reference"
        USING ERRCODE = 'restrict_violation';
    END IF;
  ELSIF NOT (OLD."status" = 'pending' OR (OLD."status" = 'confirmed' AND NEW."status" = 'voided')) THEN
    -- pending -> confirmed, bounced or voided; confirmed -> voided; the rest is final.
    RAISE EXCEPTION 'Journal entry %: its status cannot go from % to %', OLD."reference", OLD."status", NEW."status"
      USING ERRCODE = 'restrict_violation';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER "FinanceTransaction_permanent"
  BEFORE UPDATE OR DELETE ON "FinanceTransaction"
  FOR EACH ROW EXECUTE FUNCTION "protect_finance_transaction"();
