import type { BookingPaymentStatus, BookingStatus, BookingType, PaymentMethod, RoomType, TransactionCategory } from "@/lib/api/types";
import ar from "@/messages/ar/labels";

/**
 * Arabic names of the coded values, for prints not translated yet.
 * Translated ones use `useTranslations("labels")` (src/messages/<language>/labels.ts).
 * Typed as complete records, so a new key cannot ship without a name.
 */

export const BOOKING_TYPE_LABELS: Record<BookingType, string> = ar.bookingType;
export const BOOKING_STATUS_LABELS: Record<BookingStatus, string> = ar.bookingStatus;
export const BOOKING_PAYMENT_STATUS_LABELS: Record<BookingPaymentStatus, string> = ar.bookingPaymentStatus;
export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = ar.paymentMethod;
export const TRANSACTION_CATEGORY_LABELS: Record<TransactionCategory, string> = ar.transactionCategory;
export const ROOM_TYPE_LABELS: Record<RoomType, string> = ar.roomType;
