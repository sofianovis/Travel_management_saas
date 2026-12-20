import { z } from "zod";
import type { Booking, BookingType } from "@/lib/api/types";
import { BOOKING_TYPES, OPEN_BOOKING_STATUSES, PAYMENT_METHODS } from "@/lib/api/values";
import { tr } from "../i18n/browser";
import { amountText, optionalDate, optionalPhone, optionalText, requiredText } from "./fields";

/** Services with a return (or check-out) date. */
export const hasReturnDate = (type: BookingType) => type === "flight" || type === "hotel";

/**
 * The booking form; mirrors the API's CreateBookingDto. `paidAmount` and
 * `paymentMethod` are only sent for a new booking: later money goes through
 * the payment and cancel dialogs.
 */
export const bookingSchema = z
  .object({
    /** "" when the name is typed freely instead of picked from the customers. */
    customerId: z.string(),
    customerName: requiredText(() => tr("bookings.form.customerName"), { max: 200 }),
    phone: optionalPhone,
    type: z.enum(BOOKING_TYPES),
    /** "" keeps a cancelled booking cancelled. */
    status: z.union([z.enum(OPEN_BOOKING_STATUSES), z.literal("")]),
    destination: requiredText(() => tr("bookings.form.destination"), { max: 200 }),
    provider: optionalText(200),
    date: optionalDate,
    returnDate: optionalDate,
    pnr: optionalText(50),
    cost: amountText(() => tr("bookings.form.costName")),
    amount: amountText(() => tr("bookings.form.amountName")),
    paidAmount: amountText(() => tr("bookings.form.paidName"), { optional: true }),
    paymentMethod: z.enum(PAYMENT_METHODS),
    passengers: optionalText(2000),
    attachmentFileId: z.string(),
    notes: optionalText(5000),
  })
  .refine((v) => !hasReturnDate(v.type) || !v.date || !v.returnDate || v.returnDate >= v.date, {
    path: ["returnDate"],
    error: () => tr("bookings.form.returnBefore"),
  })
  .refine((v) => Number(v.paidAmount) <= Number(v.amount), {
    path: ["paidAmount"],
    error: () => tr("bookings.form.paidTooMuch"),
  });

export type BookingFormValues = z.input<typeof bookingSchema>;

export const emptyBooking: BookingFormValues = {
  customerId: "",
  customerName: "",
  phone: "",
  type: "flight",
  status: "pending",
  destination: "",
  provider: "",
  date: "",
  returnDate: "",
  pnr: "",
  cost: "",
  amount: "",
  paidAmount: "",
  paymentMethod: "Cash",
  passengers: "",
  attachmentFileId: "",
  notes: "",
};

/** Form values for editing a stored booking (nulls become ""). */
export function toBookingFormValues(booking: Booking): BookingFormValues {
  return {
    customerId: booking.customerId ?? "",
    customerName: booking.customerName,
    phone: booking.phone ?? "",
    type: booking.type,
    status: booking.status === "cancelled" ? "" : booking.status,
    destination: booking.destination ?? "",
    provider: booking.provider ?? "",
    date: booking.date ?? "",
    returnDate: booking.returnDate ?? "",
    pnr: booking.pnr ?? "",
    // Hidden from those who may not see it: never sent back (toBookingPayload).
    cost: String(booking.cost ?? 0),
    amount: String(booking.amount),
    paidAmount: String(booking.paidAmount),
    paymentMethod: booking.paymentMethod ?? "Cash",
    passengers: booking.passengers ?? "",
    attachmentFileId: booking.attachmentFileId ?? "",
    notes: booking.notes ?? "",
  };
}

/**
 * The request body: the API turns "" into null, and an empty status means
 * "unchanged". Without `withCost` (the 'booking.cost' right) the cost is
 * not sent, so the one stored stays as it is.
 */
export function toBookingPayload(values: z.output<typeof bookingSchema>, editing: boolean, withCost = true) {
  const { paidAmount, paymentMethod, cost, ...rest } = values;
  return {
    ...rest,
    returnDate: hasReturnDate(values.type) ? values.returnDate : "",
    ...(withCost ? { cost: Number(cost) } : {}),
    amount: Number(values.amount),
    ...(editing ? {} : { paidAmount: Number(paidAmount), paymentMethod }),
  };
}
