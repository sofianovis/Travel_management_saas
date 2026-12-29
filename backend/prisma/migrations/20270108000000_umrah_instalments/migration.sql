-- Payment dates of Umrah bookings (phase 2, piece 6, step A).
--
-- * The instalments agreed for a booking, one a day at most. How much of each
--   is paid is worked out when read (src/umrah/umrah-instalments.ts), so
--   payments never change these rows. Today's bookings get none: they go on
--   following their terms (deposit when booking, the rest on the balance date).
-- * The number of payments after the deposit is one more value in the terms,
--   which are JSON: nothing to change here.
-- * "Accept a payment after the balance date": a new right.

-- CreateTable
CREATE TABLE "UmrahInstalment" (
    "id" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "dueOn" DATE NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "withBalance" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "UmrahInstalment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "UmrahInstalment_bookingId_dueOn_key" ON "UmrahInstalment"("bookingId", "dueOn");

-- AddForeignKey
ALTER TABLE "UmrahInstalment" ADD CONSTRAINT "UmrahInstalment_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "UmrahBooking"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "UmrahInstalment" ADD CONSTRAINT "UmrahInstalment_amount_check" CHECK ("amount" > 0);

-- Branch managers have the new right by default. Those whose rights were
-- chosen one by one get it too (decided 2026-12-24: going past the date needs a
-- manager); an admin can untick it.
ALTER TABLE "User" DROP CONSTRAINT "User_rights_check";
UPDATE "User" SET "rights" = array_append("rights", 'payment.extend')
WHERE "role" = 'branch_manager' AND "customRights" AND NOT ('payment.extend' = ANY ("rights"));
ALTER TABLE "User" ADD CONSTRAINT "User_rights_check" CHECK ("rights" <@ ARRAY[
  'price.discount', 'deposit.waive', 'payment.extend', 'money.refund', 'expense.record', 'journal.all', 'booking.cost',
  'profit.view', 'umrah.manage', 'list.export', 'list.import', 'activity.read', 'entry.void', 'record.delete'
]::TEXT[]);
