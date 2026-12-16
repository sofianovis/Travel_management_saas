import type { BloodType, BookingPaymentStatus, BookingStatus, BookingType, CustomerType, Gender, PackageStatus, PaymentMethod, PlanName, RoomType, TransactionCategory, TransactionStatus, TransactionType, VisaStatus } from "@/lib/api/types";
import {
  BLOOD_TYPES,
  BOOKING_PAYMENT_STATUSES,
  BOOKING_STATUSES,
  BOOKING_TYPES,
  CUSTOMER_TYPES,
  EXPENSE_CATEGORIES,
  GENDERS,
  INCOME_CATEGORIES,
  OPEN_BOOKING_STATUSES,
  PACKAGE_STATUSES,
  PAYMENT_METHODS,
  PLAN_NAMES,
  ROOM_TYPES,
  TRANSACTION_STATUSES,
  VISA_STATUSES,
} from "@/lib/api/values";
import ar from "@/messages/ar/labels";

/**
 * Arabic names of the coded values, for pages not translated yet. Translated
 * ones use `useTranslations("labels")` (src/messages/<language>/labels.ts).
 * Typed as complete records, so a new key cannot ship without a name.
 */

export const PLAN_LABELS: Record<PlanName, string> = ar.plan;
export const CUSTOMER_TYPE_LABELS: Record<CustomerType, string> = ar.customerType;
export const GENDER_LABELS: Record<Gender, string> = ar.gender;
export const BOOKING_TYPE_LABELS: Record<BookingType, string> = ar.bookingType;
export const BOOKING_STATUS_LABELS: Record<BookingStatus, string> = ar.bookingStatus;
export const BOOKING_PAYMENT_STATUS_LABELS: Record<BookingPaymentStatus, string> = ar.bookingPaymentStatus;
export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = ar.paymentMethod;
export const TRANSACTION_TYPE_LABELS: Record<TransactionType, string> = ar.transactionType;
export const TRANSACTION_STATUS_LABELS: Record<TransactionStatus, string> = ar.transactionStatus;
export const TRANSACTION_CATEGORY_LABELS: Record<TransactionCategory, string> = ar.transactionCategory;
export const PACKAGE_STATUS_LABELS: Record<PackageStatus, string> = ar.packageStatus;
export const ROOM_TYPE_LABELS: Record<RoomType, string> = ar.roomType;
export const VISA_STATUS_LABELS: Record<VisaStatus, string> = ar.visaStatus;

/** `{ value, label }` pairs in the API's order, for selects and filter tabs. */
export const options = <K extends string>(values: readonly K[], labels: Record<K, string>) =>
  values.map((value) => ({ value, label: labels[value] }));

export const PLAN_OPTIONS = options(PLAN_NAMES, PLAN_LABELS);
export const CUSTOMER_TYPE_OPTIONS = options(CUSTOMER_TYPES, CUSTOMER_TYPE_LABELS);
export const GENDER_OPTIONS = options(GENDERS, GENDER_LABELS);
export const BOOKING_TYPE_OPTIONS = options(BOOKING_TYPES, BOOKING_TYPE_LABELS);
export const BOOKING_STATUS_OPTIONS = options(BOOKING_STATUSES, BOOKING_STATUS_LABELS);
export const OPEN_BOOKING_STATUS_OPTIONS = options(OPEN_BOOKING_STATUSES, BOOKING_STATUS_LABELS);
export const BOOKING_PAYMENT_STATUS_OPTIONS = options(BOOKING_PAYMENT_STATUSES, BOOKING_PAYMENT_STATUS_LABELS);
export const PACKAGE_STATUS_OPTIONS = options(PACKAGE_STATUSES, PACKAGE_STATUS_LABELS);
export const ROOM_TYPE_OPTIONS = options(ROOM_TYPES, ROOM_TYPE_LABELS);
export const VISA_STATUS_OPTIONS = options(VISA_STATUSES, VISA_STATUS_LABELS);
export const PAYMENT_METHOD_OPTIONS = options(PAYMENT_METHODS, PAYMENT_METHOD_LABELS);
export const TRANSACTION_STATUS_OPTIONS = options(TRANSACTION_STATUSES, TRANSACTION_STATUS_LABELS);
export const INCOME_CATEGORY_OPTIONS = options(INCOME_CATEGORIES, TRANSACTION_CATEGORY_LABELS);
export const EXPENSE_CATEGORY_OPTIONS = options(EXPENSE_CATEGORIES, TRANSACTION_CATEGORY_LABELS);
/** Blood groups read the same in every language. */
export const BLOOD_TYPE_OPTIONS = BLOOD_TYPES.map((value: BloodType) => ({ value, label: value }));
