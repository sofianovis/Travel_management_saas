-- Umrah: money still to give back after a withdrawal (phase 2, piece 2, step C).
--
-- The terms can say that a customer gets money back when the person recording
-- the withdrawal may not refund, or when a cheque has not cleared yet. That
-- amount was only in the activity log, inside the fees. The booking now
-- remembers it until it is given back.

-- AlterTable
ALTER TABLE "UmrahBooking" ADD COLUMN     "refundDue" DECIMAL(14,2) NOT NULL DEFAULT 0;

-- It is a part of the money kept, never more.
ALTER TABLE "UmrahBooking" ADD CONSTRAINT "UmrahBooking_refundDue_check" CHECK ("refundDue" >= 0 AND "refundDue" <= "cancellationFees");
