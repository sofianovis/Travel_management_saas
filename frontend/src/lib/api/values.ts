/**
 * The values the API accepts for coded fields, copied from the backend DTOs.
 *
 * They are Arabic (or English) display strings stored as-is; moving to
 * language-neutral keys is a later step. Keep this file free of imports:
 * the backend's contract test (backend/src/common/validation/frontend-contract.spec.ts)
 * loads it and fails when a list here differs from the backend's.
 */

export const ROLES = ["superadmin", "admin", "branch_manager", "employee"] as const;
/** Roles an agency admin can give to staff. */
export const AGENCY_ASSIGNABLE_ROLES = ["admin", "branch_manager", "employee"] as const;
export const PLAN_NAMES = ["basic", "pro", "enterprise"] as const;

export const CUSTOMER_TYPES = ["Regular", "VIP", "Corporate", "عادي"] as const;
export const GENDERS = ["ذكر", "أنثى"] as const;
export const BLOOD_TYPES = ["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"] as const;

export const BOOKING_TYPES = ["طيران", "فندق", "فيزا", "نقل"] as const;
export const BOOKING_STATUSES = ["مؤكد", "قيد الانتظار", "ملغى", "قيد المعالجة"] as const;
export const BOOKING_PAYMENT_STATUSES = ["غير مدفوع", "مدفوع جزئياً", "مدفوع بالكامل"] as const;
export const BOOKING_PAYMENT_METHODS = ["نقداً", "تحويل بنكي", "بريدي موب", "شيك"] as const;

export const TRANSACTION_TYPES = ["دخل", "مصروف"] as const;
export const FINANCE_PAYMENT_METHODS = ["Cash", "CIB", "BaridiMob", "Bank Transfer", "Cheque"] as const;
export const TRANSACTION_STATUSES = ["مؤكد", "قيد المراجعة", "منجز"] as const;
/** Where a ledger entry came from: typed in on the finance page, or written by a booking / Umrah payment. */
export const LEDGER_SOURCES = ["manual", "booking", "umrah"] as const;

export const PACKAGE_STATUSES = ["مسودة", "مفتوح للتسجيل", "مغلق", "مكتمل"] as const;
export const ROOM_TYPES = ["quad", "triple", "double"] as const;
export const VISA_STATUSES = ["قيد المعالجة", "جواز مستلم", "في السفارة", "جاهزة", "تم التسليم"] as const;

export const FILE_PURPOSES = ["customer_photo", "customer_passport", "booking_attachment", "agency_logo"] as const;
