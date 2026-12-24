-- A "pay before" date on flights, hotels, visas and transport (phase 2,
-- piece 6, step B). Empty means the travel date is the last day to pay
-- (decided 2026-12-24), so the bookings already recorded need no value.
-- Whether a payment is late is worked out when read (src/common/payment-due.ts).

-- AlterTable
ALTER TABLE "GeneralBooking" ADD COLUMN "payBefore" DATE;
