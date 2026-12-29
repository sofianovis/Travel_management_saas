-- "Today" (interface audit, piece 4, step A; docs/TODAY.md).
--
-- A customer was reminded of what is left to pay on a booking, ordinary or
-- Umrah: when, by whom, by phone or on WhatsApp. Each reminder names exactly
-- one booking and goes with it.

CREATE TABLE "PaymentReminder" (
  "id" TEXT NOT NULL,
  "bookingId" TEXT,
  "umrahBookingId" TEXT,
  "channel" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdById" TEXT,
  CONSTRAINT "PaymentReminder_pkey" PRIMARY KEY ("id")
);
ALTER TABLE "PaymentReminder" ADD CONSTRAINT "PaymentReminder_channel_check" CHECK ("channel" IN ('call', 'whatsapp'));
ALTER TABLE "PaymentReminder" ADD CONSTRAINT "PaymentReminder_booking_check"
  CHECK (num_nonnulls("bookingId", "umrahBookingId") = 1);

CREATE INDEX "PaymentReminder_bookingId_createdAt_idx" ON "PaymentReminder"("bookingId", "createdAt");
CREATE INDEX "PaymentReminder_umrahBookingId_createdAt_idx" ON "PaymentReminder"("umrahBookingId", "createdAt");
CREATE INDEX "PaymentReminder_createdById_idx" ON "PaymentReminder"("createdById");

ALTER TABLE "PaymentReminder" ADD CONSTRAINT "PaymentReminder_bookingId_fkey"
  FOREIGN KEY ("bookingId") REFERENCES "GeneralBooking"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PaymentReminder" ADD CONSTRAINT "PaymentReminder_umrahBookingId_fkey"
  FOREIGN KEY ("umrahBookingId") REFERENCES "UmrahBooking"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PaymentReminder" ADD CONSTRAINT "PaymentReminder_createdById_fkey"
  FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
