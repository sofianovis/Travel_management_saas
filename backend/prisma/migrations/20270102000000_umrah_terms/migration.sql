-- Umrah: payment terms and cancellation steps (phase 2, piece 2, step C).
--
-- * A programme has its terms: deposit, days before the departure when the
--   balance is due, and what is kept from a withdrawal, step by step. They are
--   one JSON value, always read and written whole (src/umrah/umrah-terms.ts;
--   the API checks the content, the database only its shape).
-- * A booking keeps the terms it was made with. Today's programmes and bookings
--   have none: withdrawals go on as before until staff write them.
-- * The agency's settings hold the terms a new programme starts with, and two
--   rules decided by its owner.

-- AlterTable
ALTER TABLE "AgencySettings" ADD COLUMN     "cancellationBase" TEXT NOT NULL DEFAULT 'price',
ADD COLUMN     "cancellationClaim" TEXT NOT NULL DEFAULT 'staying',
ADD COLUMN     "umrahTerms" JSONB;

-- AlterTable
ALTER TABLE "UmrahBooking" ADD COLUMN     "terms" JSONB;

-- AlterTable
ALTER TABLE "UmrahPackage" ADD COLUMN     "terms" JSONB;

-- Same lists as CANCELLATION_BASES and CANCELLATION_CLAIMS in
-- src/umrah/umrah-terms.ts (db-guards.spec.ts compares them).
ALTER TABLE "AgencySettings" ADD CONSTRAINT "AgencySettings_cancellationBase_check" CHECK ("cancellationBase" IN ('price', 'paid'));
ALTER TABLE "AgencySettings" ADD CONSTRAINT "AgencySettings_cancellationClaim_check" CHECK ("cancellationClaim" IN ('staying', 'always', 'never'));

ALTER TABLE "AgencySettings" ADD CONSTRAINT "AgencySettings_umrahTerms_check" CHECK (jsonb_typeof("umrahTerms") = 'object');
ALTER TABLE "UmrahPackage" ADD CONSTRAINT "UmrahPackage_terms_check" CHECK (jsonb_typeof("terms") = 'object');
ALTER TABLE "UmrahBooking" ADD CONSTRAINT "UmrahBooking_terms_check" CHECK (jsonb_typeof("terms") = 'object');

-- "Accept a booking below the deposit": a new right that branch managers have by
-- default. Managers whose rights were chosen one by one get it too (decided
-- 2026-12-23: a manager may accept it); an admin can untick it.
ALTER TABLE "User" DROP CONSTRAINT "User_rights_check";
UPDATE "User" SET "rights" = array_append("rights", 'deposit.waive')
WHERE "role" = 'branch_manager' AND "customRights" AND NOT ('deposit.waive' = ANY ("rights"));
ALTER TABLE "User" ADD CONSTRAINT "User_rights_check" CHECK ("rights" <@ ARRAY[
  'price.discount', 'deposit.waive', 'money.refund', 'expense.record', 'journal.all', 'booking.cost',
  'profit.view', 'umrah.manage', 'list.export', 'list.import', 'activity.read', 'entry.void', 'record.delete'
]::TEXT[]);
