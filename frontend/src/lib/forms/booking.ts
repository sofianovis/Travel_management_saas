import { z } from "zod";
import type { Booking, BookingType, PaymentMethod } from "@/lib/api/types";
import { BOOKING_TYPES, OPEN_BOOKING_STATUSES, PAYMENT_METHODS } from "@/lib/api/values";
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
    customerName: requiredText("اسم العميل", { max: 200 }),
    phone: optionalPhone,
    type: z.enum(BOOKING_TYPES),
    /** "" keeps a cancelled booking cancelled. */
    status: z.union([z.enum(OPEN_BOOKING_STATUSES), z.literal("")]),
    destination: requiredText("الوجهة", { max: 200 }),
    provider: optionalText(200),
    date: optionalDate,
    returnDate: optionalDate,
    pnr: optionalText(50),
    cost: amountText("التكلفة"),
    amount: amountText("سعر البيع"),
    paidAmount: amountText("المبلغ المدفوع", { optional: true }),
    paymentMethod: z.enum(PAYMENT_METHODS),
    passengers: optionalText(2000),
    attachmentFileId: z.string(),
    notes: optionalText(5000),
  })
  .refine((v) => !hasReturnDate(v.type) || !v.date || !v.returnDate || v.returnDate >= v.date, {
    path: ["returnDate"],
    message: "تاريخ العودة لا يمكن أن يسبق تاريخ الذهاب",
  })
  .refine((v) => Number(v.paidAmount) <= Number(v.amount), {
    path: ["paidAmount"],
    message: "المبلغ المدفوع لا يمكن أن يتجاوز سعر البيع",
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
    cost: String(booking.cost),
    amount: String(booking.amount),
    paidAmount: String(booking.paidAmount),
    paymentMethod: booking.paymentMethod ?? "Cash",
    passengers: booking.passengers ?? "",
    attachmentFileId: booking.attachmentFileId ?? "",
    notes: booking.notes ?? "",
  };
}

/** The request body: the API turns "" into null, and an empty status means "unchanged". */
export function toBookingPayload(values: z.output<typeof bookingSchema>, editing: boolean) {
  const { paidAmount, paymentMethod, ...rest } = values;
  return {
    ...rest,
    returnDate: hasReturnDate(values.type) ? values.returnDate : "",
    cost: Number(values.cost),
    amount: Number(values.amount),
    ...(editing ? {} : { paidAmount: Number(paidAmount), paymentMethod }),
  };
}

/** One payment or refund, at most `max` (what is still due, or what was paid). */
export const paymentSchema = (max: number, tooMuch: string) =>
  z.object({
    amount: amountText("المبلغ", { positive: true }).refine((value) => !(Number(value) > max), tooMuch),
    method: z.enum(PAYMENT_METHODS),
  });

export type PaymentFormValues = { amount: string; method: PaymentMethod };
