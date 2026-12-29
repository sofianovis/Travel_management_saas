/**
 * The values the API accepts for coded fields, copied from the backend DTOs.
 *
 * They are English keys, labelled in src/messages/<language>/labels.ts. Keep this file free of imports:
 * the backend's contract test (backend/src/common/validation/frontend-contract.spec.ts)
 * loads it and fails when a list here differs from the backend's.
 */

export const ROLES = ["superadmin", "admin", "branch_manager", "employee"] as const;
/** Roles an agency admin can give to staff. */
export const AGENCY_ASSIGNABLE_ROLES = ["admin", "branch_manager", "employee"] as const;
export const PLAN_NAMES = ["basic", "pro", "enterprise"] as const;

/** Rights a staff member may be given (phase 1, piece 3), in the order of the staff form. Admins have them all. */
export const RIGHTS = [
  "price.discount",
  "deposit.waive",
  "payment.extend",
  "banned.accept",
  "payment.cancel",
  "money.refund",
  "expense.record",
  "journal.all",
  "booking.cost",
  "profit.view",
  "umrah.manage",
  "list.export",
  "list.import",
  "activity.read",
  "entry.void",
  "record.delete",
] as const;
/** What each role can do until the admin chooses otherwise for the person. */
export const BRANCH_MANAGER_RIGHTS = [
  "price.discount",
  "deposit.waive",
  "payment.extend",
  "banned.accept",
  "payment.cancel",
  "money.refund",
  "expense.record",
  "journal.all",
  "booking.cost",
  "profit.view",
  "umrah.manage",
  "list.export",
  "list.import",
  "activity.read",
] as const;
export const EMPLOYEE_RIGHTS = ["booking.cost"] as const;
/** Lists whose export is recorded in the activity log (POST /activity/exports). */
export const EXPORTED_LISTS = ["customers", "bookings", "finance", "manifest"] as const;

export const CUSTOMER_TYPES = ["Regular", "VIP", "Corporate"] as const;
export const GENDERS = ["male", "female"] as const;
export const BLOOD_TYPES = ["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"] as const;
/** Kinds of vaccine against meningitis; how long each is accepted: lib/umrah/papers.ts. */
export const MENINGITIS_TYPES = ["conjugate", "polysaccharide"] as const;

export const BOOKING_TYPES = ["flight", "hotel", "visa", "transport"] as const;
export const BOOKING_STATUSES = ["confirmed", "pending", "cancelled"] as const;
/** Statuses a form may set; cancelling is its own request (POST /bookings/:id/cancel). */
export const OPEN_BOOKING_STATUSES = ["confirmed", "pending"] as const;
/** Worked out by the API from the price and the amount paid. */
export const BOOKING_PAYMENT_STATUSES = ["unpaid", "partial", "paid"] as const;
/** Filters and sorting of the bookings table. */
export const BOOKING_SORTS = ["createdAt", "date", "customerName", "amount"] as const;
export const BOOKING_PERIODS = ["today", "week", "month"] as const;
export const BOOKING_DATE_FIELDS = ["travel", "booked"] as const;

/** How money changes hands, on the finance page and on bookings. */
export const PAYMENT_METHODS = ["Cash", "CIB", "BaridiMob", "Bank Transfer", "Cheque"] as const;

export const TRANSACTION_TYPES = ["income", "expense"] as const;
/** Only "confirmed" entries count in totals; a cheque received is "pending" until the bank answers. */
export const TRANSACTION_STATUSES = ["confirmed", "pending", "bounced", "voided"] as const;
export const INCOME_CATEGORIES = ["flight_sales", "hotel_sales", "visa_sales", "transport_sales", "umrah_sales", "other_income"] as const;
export const EXPENSE_CATEGORIES = ["supplier_payments", "operating_costs", "salaries", "marketing", "refunds", "other_expense"] as const;
/** How the profit report's table is split (GET /finance/profits). */
export const PROFIT_GROUPS = ["service", "package", "employee", "branch"] as const;
/** Categories of a travel agency licence (Ministry of Tourism). */
export const LICENCE_CATEGORIES = ["A", "B"] as const;
/** Cash recorded while the person's till is not open: allowed with a warning, or refused (GET /shifts/status). */
export const CASH_RULES = ["warn", "refuse"] as const;
/** Sorting of the ledger table, and the dashboard's periods. */
export const TRANSACTION_SORTS = ["date", "amount"] as const;
export const OVERVIEW_PERIODS = ["all", "month", "week", "today"] as const;
/** Where a ledger entry came from: typed in on the finance page, or written by a booking / Umrah payment. */
export const LEDGER_SOURCES = ["manual", "booking", "umrah"] as const;

export const PACKAGE_STATUSES = ["draft", "open", "closed", "completed"] as const;
/** Sorting of the packages table. "next": the next departure first, then those without a date, then those that left. */
export const PACKAGE_SORTS = ["next", "departure", "name"] as const;
/** Cheapest first: a new traveller starts in the first one the package sells. */
export const ROOM_TYPES = ["quint", "quad", "triple", "double", "single"] as const;
/** Decides the price, and whether they take a seat and a bed (lib/umrah/travellers.ts). */
export const PILGRIM_KINDS = ["adult", "child_bed", "child_no_bed", "infant"] as const;
/** In the order a visa moves; "rejected" ends it. */
/** The follow-up of a pilgrim, in order; each agency chooses which it follows (lib/umrah/steps.ts). */
export const FOLLOW_UP_STEPS = ["onpo", "insurance", "nusuk", "visa"] as const;
export const STEP_STATES = ["todo", "sent", "done", "refused"] as const;

/** Where a hotel stay is; "other" comes with the city's name. */
export const STAY_CITIES = ["makkah", "madinah", "jeddah", "other"] as const;
export const STAY_MEALS = ["none", "breakfast", "half_board", "full_board"] as const;
/** Umrah terms: a part of a price as a percentage or an amount, and the agency's two rules about withdrawals. */
export const SHARE_UNITS = ["percent", "amount"] as const;
export const CANCELLATION_BASES = ["price", "paid"] as const;
export const CANCELLATION_CLAIMS = ["staying", "always", "never"] as const;
/** For whom an agency is warned when no mahram is chosen, and what a mahram is to the pilgrim (lib/umrah/mahram.ts). */
export const MAHRAM_RULES = ["women_minors", "minors", "never"] as const;
export const MAHRAM_RELATIONS = [
  "husband",
  "father",
  "son",
  "brother",
  "grandfather",
  "grandson",
  "uncle",
  "nephew",
  "father_in_law",
  "son_in_law",
  "mother",
  "grandmother",
  "sister",
  "aunt",
  "guardian",
  "other",
] as const;
/** What a pilgrim's file can be asked to hold; each agency chooses (lib/umrah/documents.ts). */
export const PILGRIM_DOCUMENTS = [
  "passport",
  "passport_scan",
  "passport_validity",
  "photo",
  "vaccine",
  "vaccine_scan",
  "contract",
  "parental_consent",
] as const;

export const FILE_PURPOSES = ["customer_photo", "customer_passport", "customer_vaccine", "booking_attachment", "agency_logo"] as const;
