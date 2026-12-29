-- Step 8 (audit Q4): calendar dates stored as text become real DATE columns,
-- so they can be range-queried, sorted and validated by the database.
--
-- Hand-written: `prisma migrate diff` drops and re-adds a column whose type
-- changes, which would erase every date. ALTER ... USING converts in place
-- (and rebuilds the (agencyId, date) indexes). Empty strings, which the old
-- pages stored for "no date", become NULL. A value that is not a valid
-- YYYY-MM-DD date makes the cast fail and the whole migration roll back.
--
-- The API still sends these fields as "YYYY-MM-DD"
-- (src/common/serialization/response-serializer.ts).

ALTER TABLE "Customer"
  ALTER COLUMN "dateOfBirth"    SET DATA TYPE DATE USING NULLIF(btrim("dateOfBirth"), '')::date,
  ALTER COLUMN "passportIssue"  SET DATA TYPE DATE USING NULLIF(btrim("passportIssue"), '')::date,
  ALTER COLUMN "passportExpiry" SET DATA TYPE DATE USING NULLIF(btrim("passportExpiry"), '')::date;

ALTER TABLE "UmrahPackage"
  ALTER COLUMN "departure"  SET DATA TYPE DATE USING NULLIF(btrim("departure"), '')::date,
  ALTER COLUMN "returnDate" SET DATA TYPE DATE USING NULLIF(btrim("returnDate"), '')::date;

ALTER TABLE "Pilgrim"
  ALTER COLUMN "dateOfBirth" SET DATA TYPE DATE USING NULLIF(btrim("dateOfBirth"), '')::date;

-- Required column: an empty value has no meaningful date and fails the cast.
ALTER TABLE "FinanceTransaction"
  ALTER COLUMN "date" SET DATA TYPE DATE USING btrim("date")::date;

ALTER TABLE "GeneralBooking"
  ALTER COLUMN "date"       SET DATA TYPE DATE USING NULLIF(btrim("date"), '')::date,
  ALTER COLUMN "returnDate" SET DATA TYPE DATE USING NULLIF(btrim("returnDate"), '')::date;
