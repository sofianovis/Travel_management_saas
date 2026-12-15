import type { BloodType, BookingPaymentStatus, BookingStatus, BookingType, CustomerType, Gender, PaymentMethod } from "@/lib/api/types";
import {
  BLOOD_TYPES,
  BOOKING_PAYMENT_STATUSES,
  BOOKING_STATUSES,
  BOOKING_TYPES,
  CUSTOMER_TYPES,
  GENDERS,
  OPEN_BOOKING_STATUSES,
  PAYMENT_METHODS,
} from "@/lib/api/values";

/**
 * Arabic labels for the coded values the API stores as English keys.
 * Typed as complete records, so a new key cannot ship without a label.
 */

export const CUSTOMER_TYPE_LABELS: Record<CustomerType, string> = {
  Regular: "فرد",
  VIP: "مميز (VIP)",
  Corporate: "شركة",
};

export const GENDER_LABELS: Record<Gender, string> = {
  male: "ذكر",
  female: "أنثى",
};

export const BOOKING_TYPE_LABELS: Record<BookingType, string> = {
  flight: "طيران",
  hotel: "فندق",
  visa: "تأشيرة",
  transport: "نقل",
};

export const BOOKING_STATUS_LABELS: Record<BookingStatus, string> = {
  confirmed: "مؤكد",
  pending: "قيد الانتظار",
  cancelled: "ملغى",
};

export const BOOKING_PAYMENT_STATUS_LABELS: Record<BookingPaymentStatus, string> = {
  unpaid: "غير مدفوع",
  partial: "مدفوع جزئياً",
  paid: "مدفوع بالكامل",
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  Cash: "نقداً",
  CIB: "بطاقة بنكية (CIB)",
  BaridiMob: "بريدي موب",
  "Bank Transfer": "تحويل بنكي",
  Cheque: "شيك",
};

/** `{ value, label }` pairs in the API's order, for selects and filter tabs. */
export const options = <K extends string>(values: readonly K[], labels: Record<K, string>) =>
  values.map((value) => ({ value, label: labels[value] }));

export const CUSTOMER_TYPE_OPTIONS = options(CUSTOMER_TYPES, CUSTOMER_TYPE_LABELS);
export const GENDER_OPTIONS = options(GENDERS, GENDER_LABELS);
export const BOOKING_TYPE_OPTIONS = options(BOOKING_TYPES, BOOKING_TYPE_LABELS);
export const BOOKING_STATUS_OPTIONS = options(BOOKING_STATUSES, BOOKING_STATUS_LABELS);
export const OPEN_BOOKING_STATUS_OPTIONS = options(OPEN_BOOKING_STATUSES, BOOKING_STATUS_LABELS);
export const BOOKING_PAYMENT_STATUS_OPTIONS = options(BOOKING_PAYMENT_STATUSES, BOOKING_PAYMENT_STATUS_LABELS);
export const PAYMENT_METHOD_OPTIONS = options(PAYMENT_METHODS, PAYMENT_METHOD_LABELS);
/** Blood groups read the same in every language. */
export const BLOOD_TYPE_OPTIONS = BLOOD_TYPES.map((value: BloodType) => ({ value, label: value }));
