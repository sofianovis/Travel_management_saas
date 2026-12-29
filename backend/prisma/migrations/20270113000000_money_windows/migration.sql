-- The money windows (interface audit, piece 1, step B; docs/MONEY_WINDOWS.md).
--
-- * TillShift.gapReason: why the counted cash differed from what was expected.
--   Tills closed before this have none, so no CHECK asks for it.
-- * GeneralBooking.refundDue: money promised to the customer of a cancelled
--   booking, still held by the agency. Part of paidAmount, like
--   UmrahBooking.refundDue is part of what was kept.
-- * GeneralBooking.costBeforeCancel: the cost a cancellation replaced, given
--   back when the booking is reopened. Costs replaced before this are unknown.
-- * AgencySettings.cashWithoutTill: cash recorded while no till is open is
--   allowed with a warning, or refused.
-- * Two new rights: cancel a customer's payment recorded by mistake, and book
--   for a customer on the blacklist.

ALTER TABLE "TillShift" ADD COLUMN "gapReason" TEXT;

ALTER TABLE "GeneralBooking"
  ADD COLUMN "refundDue" DECIMAL(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN "costBeforeCancel" DECIMAL(14,2);
ALTER TABLE "GeneralBooking" ADD CONSTRAINT "GeneralBooking_refundDue_check"
  CHECK ("refundDue" = 0 OR ("refundDue" > 0 AND "refundDue" <= "paidAmount" AND "status" = 'cancelled'));

ALTER TABLE "AgencySettings" ADD COLUMN "cashWithoutTill" TEXT NOT NULL DEFAULT 'warn';
ALTER TABLE "AgencySettings" ADD CONSTRAINT "AgencySettings_cashWithoutTill_check" CHECK ("cashWithoutTill" IN ('warn', 'refuse'));

-- Branch managers have both rights by default. Those whose rights were chosen
-- one by one get them too (decided 2026-12-27: a manager may do both); an
-- admin can untick them.
ALTER TABLE "User" DROP CONSTRAINT "User_rights_check";
UPDATE "User" SET "rights" = "rights" || ARRAY['payment.cancel', 'banned.accept']
WHERE "role" = 'branch_manager' AND "customRights";
ALTER TABLE "User" ADD CONSTRAINT "User_rights_check" CHECK ("rights" <@ ARRAY[
  'price.discount', 'deposit.waive', 'payment.extend', 'banned.accept', 'payment.cancel', 'money.refund', 'expense.record',
  'journal.all', 'booking.cost', 'profit.view', 'umrah.manage', 'list.export', 'list.import', 'activity.read',
  'entry.void', 'record.delete'
]::TEXT[]);
