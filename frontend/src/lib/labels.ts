import type { BloodType, BookingPaymentStatus, BookingStatus, BookingType, PaymentMethod, PlanName, RoomType, TransactionCategory } from "@/lib/api/types";
import { BLOOD_TYPES, PLAN_NAMES } from "@/lib/api/values";
import ar from "@/messages/ar/labels";

/**
 * Arabic names of the coded values, for pages and prints not translated yet.
 * Translated ones use `useTranslations("labels")` (src/messages/<language>/labels.ts).
 * Typed as complete records, so a new key cannot ship without a name.
 */

export const PLAN_LABELS: Record<PlanName, string> = ar.plan;
export const BOOKING_TYPE_LABELS: Record<BookingType, string> = ar.bookingType;
export const BOOKING_STATUS_LABELS: Record<BookingStatus, string> = ar.bookingStatus;
export const BOOKING_PAYMENT_STATUS_LABELS: Record<BookingPaymentStatus, string> = ar.bookingPaymentStatus;
export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = ar.paymentMethod;
export const TRANSACTION_CATEGORY_LABELS: Record<TransactionCategory, string> = ar.transactionCategory;
export const ROOM_TYPE_LABELS: Record<RoomType, string> = ar.roomType;

/** `{ value, label }` pairs in the API's order, for selects and filter tabs. */
export const options = <K extends string>(values: readonly K[], labels: Record<K, string>) =>
  values.map((value) => ({ value, label: labels[value] }));

export const PLAN_OPTIONS = options(PLAN_NAMES, PLAN_LABELS);
/** Blood groups read the same in every language. */
export const BLOOD_TYPE_OPTIONS = BLOOD_TYPES.map((value: BloodType) => ({ value, label: value }));
