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

/**
 * Arabic labels for the coded values the API stores as English keys.
 * Typed as complete records, so a new key cannot ship without a label.
 */

export const PLAN_LABELS: Record<PlanName, string> = {
  basic: "الأساسية",
  pro: "الاحترافية",
  enterprise: "المؤسسات",
};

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

export const TRANSACTION_TYPE_LABELS: Record<TransactionType, string> = {
  income: "دخل",
  expense: "مصروف",
};

export const TRANSACTION_STATUS_LABELS: Record<TransactionStatus, string> = {
  confirmed: "مؤكد",
  pending: "قيد التحصيل",
  bounced: "مرفوض من البنك",
  voided: "ملغى",
};

export const TRANSACTION_CATEGORY_LABELS: Record<TransactionCategory, string> = {
  flight_sales: "مبيعات طيران",
  hotel_sales: "مبيعات فنادق",
  visa_sales: "خدمات تأشيرة",
  transport_sales: "مبيعات نقل",
  umrah_sales: "حج وعمرة",
  other_income: "إيرادات أخرى",
  supplier_payments: "مدفوعات للموردين",
  operating_costs: "مصاريف تشغيلية",
  salaries: "رواتب وأجور",
  marketing: "تسويق وإعلانات",
  refunds: "إرجاع أموال للعملاء",
  other_expense: "مصاريف أخرى",
};

export const PACKAGE_STATUS_LABELS: Record<PackageStatus, string> = {
  draft: "مسودة",
  open: "مفتوح للتسجيل",
  closed: "مغلق",
  completed: "مكتمل",
};

export const ROOM_TYPE_LABELS: Record<RoomType, string> = {
  quad: "رباعية",
  triple: "ثلاثية",
  double: "ثنائية",
};

export const VISA_STATUS_LABELS: Record<VisaStatus, string> = {
  pending: "قيد المعالجة",
  passport_received: "جواز مستلم",
  at_embassy: "في السفارة",
  ready: "جاهزة",
  delivered: "تم التسليم",
  rejected: "مرفوضة",
};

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
