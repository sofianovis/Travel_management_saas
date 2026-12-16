"use client";

import { PaymentDialog } from "@/components/payments/PaymentDialog";
import type { Booking } from "@/lib/api/types";
import { BOOKING_KEYS, remainingOf } from "./booking-utils";

/** Records money received on a booking, or given back to the customer. */
export function BookingPaymentDialog({ booking, onClose }: { booking: Booking | null; onClose: () => void }) {
  return (
    <PaymentDialog
      target={
        booking && {
          id: booking.id,
          reference: booking.reference,
          customerName: booking.customerName,
          total: booking.amount,
          paid: booking.paidAmount,
          pending: booking.pendingAmount,
          due: remainingOf(booking),
          method: booking.paymentMethod,
          endpoint: `/bookings/${booking.id}/payments`,
        }
      }
      invalidate={BOOKING_KEYS}
      onClose={onClose}
    />
  );
}
