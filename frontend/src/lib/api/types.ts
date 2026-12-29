/**
 * Shapes of what the API returns, as the browser receives them (JSON):
 * money is a number, date-only fields are "YYYY-MM-DD", timestamps are ISO
 * strings (see the backend's ResponseSerializerInterceptor).
 *
 * Hand-written from the backend's Prisma schema and services. The coded
 * value lists live in ./values.ts and are checked against the backend by a
 * contract test.
 */
import type { Language } from "@/lib/i18n/config";
import type * as V from "./values";

type ValueOf<T extends readonly string[]> = T[number];

export type Role = ValueOf<typeof V.ROLES>;
export type Right = ValueOf<typeof V.RIGHTS>;
export type PlanName = ValueOf<typeof V.PLAN_NAMES>;
export type CustomerType = ValueOf<typeof V.CUSTOMER_TYPES>;
export type Gender = ValueOf<typeof V.GENDERS>;
export type BloodType = ValueOf<typeof V.BLOOD_TYPES>;
export type MeningitisType = ValueOf<typeof V.MENINGITIS_TYPES>;
export type BookingType = ValueOf<typeof V.BOOKING_TYPES>;
export type BookingStatus = ValueOf<typeof V.BOOKING_STATUSES>;
export type BookingPaymentStatus = ValueOf<typeof V.BOOKING_PAYMENT_STATUSES>;
export type BookingSort = ValueOf<typeof V.BOOKING_SORTS>;
export type BookingPeriod = ValueOf<typeof V.BOOKING_PERIODS>;
export type BookingDateField = ValueOf<typeof V.BOOKING_DATE_FIELDS>;
export type PaymentMethod = ValueOf<typeof V.PAYMENT_METHODS>;
export type TransactionType = ValueOf<typeof V.TRANSACTION_TYPES>;
export type TransactionStatus = ValueOf<typeof V.TRANSACTION_STATUSES>;
export type TransactionCategory = ValueOf<typeof V.INCOME_CATEGORIES> | ValueOf<typeof V.EXPENSE_CATEGORIES>;
export type TransactionSort = ValueOf<typeof V.TRANSACTION_SORTS>;
export type ProfitGroup = ValueOf<typeof V.PROFIT_GROUPS>;
export type LicenceCategory = ValueOf<typeof V.LICENCE_CATEGORIES>;
export type OverviewPeriod = ValueOf<typeof V.OVERVIEW_PERIODS>;
export type LedgerSource = ValueOf<typeof V.LEDGER_SOURCES>;
export type PackageStatus = ValueOf<typeof V.PACKAGE_STATUSES>;
export type PackageSort = ValueOf<typeof V.PACKAGE_SORTS>;
export type RoomType = ValueOf<typeof V.ROOM_TYPES>;
export type PilgrimKind = ValueOf<typeof V.PILGRIM_KINDS>;
export type FollowUpStep = ValueOf<typeof V.FOLLOW_UP_STEPS>;
export type StepState = ValueOf<typeof V.STEP_STATES>;
export type StayCity = ValueOf<typeof V.STAY_CITIES>;
export type StayMeals = ValueOf<typeof V.STAY_MEALS>;
export type ShareUnit = ValueOf<typeof V.SHARE_UNITS>;
export type CancellationBase = ValueOf<typeof V.CANCELLATION_BASES>;
export type CancellationClaim = ValueOf<typeof V.CANCELLATION_CLAIMS>;
export type MahramRule = ValueOf<typeof V.MAHRAM_RULES>;
export type CashRule = ValueOf<typeof V.CASH_RULES>;
export type MahramRelation = ValueOf<typeof V.MAHRAM_RELATIONS>;
export type PilgrimDocument = ValueOf<typeof V.PILGRIM_DOCUMENTS>;
export type FilePurpose = ValueOf<typeof V.FILE_PURPOSES>;

/** "YYYY-MM-DD" (a calendar date, no time zone). */
export type DateOnly = string;
/** ISO 8601 timestamp. */
export type Timestamp = string;

// --- Session --------------------------------------------------------------

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  isSystemAdmin: boolean;
  agencyId: string;
  branchId: string | null;
  /** Null until the user chooses one. */
  language: Language | null;
  /**
   * What the person may do (every right for admins). Missing in a session
   * saved before phase 1 piece 3 until GET /auth/me answers: see lib/rights.ts.
   */
  rights?: Right[];
  /** Most they may give back in one day; null: no limit. */
  refundLimit?: number | null;
  /** True while a platform admin is acting as this agency (GET /auth/me). */
  impersonated?: boolean;
}

/** GET /auth/me. */
export interface CurrentUser extends SessionUser {
  /** Null without a branch, and in an agency that has only one: there is nothing to tell apart. */
  branchName: string | null;
}

/** POST /auth/login, /auth/register, /auth/refresh, and impersonation. */
export interface SessionResponse {
  access_token: string;
  user: SessionUser;
  /** Signed in with a recovery code (POST /auth/login/code): how many are left. */
  recoveryCodesLeft?: number;
  /** Two-step sign-in was just set up (POST /auth/login/enable): shown once. */
  recoveryCodes?: string[];
}

/**
 * POST /auth/login when the password is right but two-step sign-in comes
 * next: a code ("code"), or setting it up first ("setup", platform admin).
 */
export interface SignInStep {
  twoFactor: "code" | "setup";
  /** Carries the sign-in to the next step, for 5 minutes. */
  ticket: string;
}

/** GET /auth/two-factor. */
export interface TwoFactorStatus {
  enabled: boolean;
  enabledAt: Timestamp | null;
  recoveryCodesLeft: number;
  /** The platform admin cannot sign in without it. */
  required: boolean;
}

/** POST /auth/two-factor/setup and /auth/login/setup: what the phone app needs. */
export interface TwoFactorSetup {
  /** Base32, to type when the QR code cannot be scanned. */
  secret: string;
  /** otpauth:// URI, drawn as the QR code. */
  uri: string;
}

// --- Files ----------------------------------------------------------------

export interface StoredFileSummary {
  id: string;
  purpose: FilePurpose;
  originalName: string;
  mimeType: string;
  size: number;
  createdAt: Timestamp;
}

// --- Agency ---------------------------------------------------------------

export interface Branch {
  id: string;
  agencyId: string;
  name: string;
  address: string | null;
  phone: string | null;
  isMain: boolean;
  createdAt: Timestamp;
  /** Set on a closed branch: its records stay, nothing new goes in. */
  closedAt: Timestamp | null;
}

/** A branch in the settings list. */
export interface BranchRow extends Branch {
  activeStaff: number;
  /** Something was recorded in it: it can be closed but not deleted. */
  inUse: boolean;
}

/** A staff account (never includes the password). */
export interface StaffUser {
  id: string;
  agencyId: string;
  branchId: string | null;
  name: string;
  email: string;
  role: Role;
  isActive: boolean;
  createdAt: Timestamp;
  branch: Branch | null;
  /** What the person may do now: their role's defaults, or the admin's choice. */
  rights: Right[];
  /** True when the admin chose rights other than the role's. */
  customRights: boolean;
  /** Most they may give back in one day; null: no limit. */
  refundLimit: number | null;
  /** When they turned two-step sign-in on; null: off. */
  twoFactorEnabledAt: Timestamp | null;
}

/** What a new agency has already done (GET /settings/first-steps). */
export type FirstSteps = Record<"logo" | "branch" | "staff" | "customer" | "booking", boolean>;

export interface AgencySettings {
  id: string;
  agencyId: string;
  agencyName: string;
  phone: string | null;
  address: string | null;
  rc: string | null;
  nif: string | null;
  nis: string | null;
  nai: string | null;
  email: string | null;
  whatsapp: string | null;
  facebookUrl: string | null;
  instagramUrl: string | null;
  workingHours: string | null;
  bankName: string | null;
  /** 20 digits, no spaces. */
  rib: string | null;
  bookingTerms: string | null;
  cancellationPolicy: string | null;
  /** Ministry of Tourism licence, printed in the header of every document. */
  licenceNumber: string | null;
  licenceCategory: LicenceCategory | null;
  licenceExpiry: DateOnly | null;
  /** Professional insurance; both expiry dates are reminded on the dashboard. */
  insuranceCompany: string | null;
  insurancePolicy: string | null;
  insuranceExpiry: DateOnly | null;
  logoFileId: string | null;
  logoFile: StoredFileSummary | null;
  currency: string;
  /** 0: none. */
  monthlyTarget: number;
  /** Umrah: a traveller younger than this on the return date is proposed as a child. */
  childAgeLimit: number;
  /** Umrah: the terms a new programme starts with. */
  umrahTerms: OfferTerms | null;
  /** What a cancellation percentage is taken from. */
  cancellationBase: CancellationBase;
  /** Who still owes the part of a cancellation fee that payments do not cover. */
  cancellationClaim: CancellationClaim;
  /** Umrah: who staff are warned about when no mahram is chosen. */
  mahramRule: MahramRule;
  /** Cash recorded by someone whose till is not open: allowed with a warning, or refused. */
  cashWithoutTill: CashRule;
  /** The list of first steps was put away. */
  firstStepsHidden: boolean;
  /** Umrah: what a pilgrim's file must hold to be complete. Empty: not followed. */
  pilgrimDocuments: PilgrimDocument[];
  /** Umrah: the steps followed for each pilgrim. Empty: none. */
  followUpSteps: FollowUpStep[];
  updatedAt: Timestamp;
}

// --- Customers ------------------------------------------------------------

export interface FollowUp {
  id: string;
  text: string;
  date: string;
  isDone: boolean;
}

export interface Customer {
  id: string;
  agencyId: string;
  branchId: string | null;
  name: string;
  nameLatin: string | null;
  firstName: string | null;
  lastName: string | null;
  firstNameLatin: string | null;
  lastNameLatin: string | null;
  fatherName: string | null;
  fatherNameLatin: string | null;
  grandfatherName: string | null;
  grandfatherNameLatin: string | null;
  profession: string | null;
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  /** A relative to call about this person during a trip. */
  contactName: string | null;
  contactPhone: string | null;
  type: CustomerType;
  tags: string[];
  joined: Timestamp;
  gender: Gender | null;
  address: string | null;
  commune: string | null;
  wilaya: string | null;
  bloodType: BloodType | null;
  nationality: string | null;
  dateOfBirth: DateOnly | null;
  placeOfBirth: string | null;
  nin: string | null;
  passport: string | null;
  passportIssue: DateOnly | null;
  passportExpiry: DateOnly | null;
  /** A new passport was asked for. */
  passportRenewing: boolean;
  passportExpected: DateOnly | null;
  mahramName: string | null;
  mahramRelation: string | null;
  /** Vaccine against meningitis (ACWY). */
  meningitisDate: DateOnly | null;
  /** Null when the certificate does not say. */
  meningitisType: MeningitisType | null;
  healthIssues: string | null;
  notes: string | null;
  familyId: string | null;
  familyRelation: string | null;
  photoFileId: string | null;
  passportFileId: string | null;
  meningitisFileId: string | null;
  photoFile: StoredFileSummary | null;
  passportFile: StoredFileSummary | null;
  meningitisFile: StoredFileSummary | null;
  followUps: FollowUp[] | null;
}

/**
 * How far a value read on a passport can be trusted. `verified`: its check
 * digit is right. `compare`: nothing proves it. `doubtful`: to be typed.
 */
export type PassportTrust = "verified" | "compare" | "doubtful";
export type PassportField = "passport" | "passportExpiry" | "dateOfBirth" | "lastNameLatin" | "firstNameLatin" | "gender" | "nationality";
/** The values of a passport photo, for the customer form. Nationality is a code: "DZA". */
export type PassportReading = Record<PassportField, { value: string | null; trust: PassportTrust }>;
/** POST /passports/read. `reading` is null when the photo shows no readable passport; `turn`: degrees clockwise that put the photo upright. */
export type PhotoReading = { reading: PassportReading | null; turn: number };

/** GET /customers/summary: light fields for pickers and name lookups on other pages. */
export type CustomerSummary = Pick<
  Customer,
  "id" | "name" | "nameLatin" | "phone" | "passport" | "dateOfBirth" | "type" | "tags" | "familyId" | "familyRelation" | "joined"
>;

/** GET /customers/match: who already holds a passport or national number (phase 1, piece 2). */
export interface CustomerMatch {
  passport: { id: string; name: string } | null;
  nin: { id: string; name: string } | null;
  /** Other customers who look like the same person, the latest added first: staff decide. */
  similar: SimilarCustomer[];
}

/** What tells whether it is the same person. */
export interface SimilarCustomer {
  id: string;
  name: string;
  phone: string | null;
  passport: string | null;
  dateOfBirth: string | null;
}

/** POST /customers/import/check: what the agency already has about one line of a list. */
export interface ImportMatch {
  /** Holds the line's passport or national number: the line cannot be saved. */
  holder: { field: "passport" | "nin"; id: string; name: string } | null;
  /** Looks like the same person, often with a renewed passport: staff decide. */
  similar: { id: string; name: string; passport: string | null; dateOfBirth: string | null } | null;
}
/** POST /customers/import: what became of one line, in the order sent. */
export type ImportResult = { status: "created"; customer: { id: string; name: string } } | { status: "refused"; message: string };
export type ImportSource = "passports" | "excel";

/** One step of the follow-up of a pilgrim (lib/umrah/steps.ts). */
export interface PilgrimStep {
  state: StepState;
  /** Given by the office, the insurer or the platform. */
  number: string | null;
  /** The day it reached this state; a visa's is its day of issue. */
  date: DateOnly | null;
  /** The last person who changed it; null when nobody knows. */
  by: string | null;
}

/** An Umrah trip the customer travels on, whoever pays (GET /customers/:id). */
export interface CustomerTrip {
  id: string;
  kind: PilgrimKind;
  roomType: RoomType;
  /** Null: not started. */
  visa: StepState | null;
  package: { id: string; name: string; departure: DateOnly | null; returnDate: DateOnly | null; status: PackageStatus };
}

/** GET /customers/:id: the customer with the trips they travel on. Their money: CustomerAccount. */
export interface CustomerDetail extends Customer {
  pilgrims: CustomerTrip[];
}

/** GET /customers/stats: the customers page header. */
export interface CustomerStats {
  total: number;
  vip: number;
  corporate: number;
  /** Passports expiring within 180 days (not already expired). */
  passportsExpiring: number;
}

/** One page of a paged list (`?page=&pageSize=`). */
export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

// --- Bookings -------------------------------------------------------------

export interface Booking extends DueSummary {
  id: string;
  /** Number shown to staff and customers, e.g. "B-2026-0001". */
  reference: string;
  agencyId: string;
  branchId: string | null;
  customerId: string | null;
  customerName: string;
  phone: string | null;
  type: BookingType;
  destination: string | null;
  provider: string | null;
  date: DateOnly | null;
  returnDate: DateOnly | null;
  pnr: string | null;
  status: BookingStatus;
  paymentStatus: BookingPaymentStatus;
  amount: number;
  paidAmount: number;
  /** The part of `paidAmount` the bank has not cleared yet (cheques). */
  pendingAmount: number;
  /** Money was recorded on it, even if all was refunded since: it can be cancelled, not deleted. */
  everPaid: boolean;
  /** What the sale cost the agency; left out for those without the 'booking.cost' right. */
  cost?: number;
  /** The cost it had before it was cancelled, which comes back when it is reopened; left out with `cost`. */
  costBeforeCancel?: number | null;
  /** Cancelled: promised to the customer and not given back yet. Part of `paidAmount`. */
  refundDue: number;
  /** The customer is on the blacklist today. */
  customerBanned: boolean;
  /** The number on the customer's file; null without a file or a number. */
  customerPhone: string | null;
  notes: string | null;
  /** Method of the last payment or refund. */
  paymentMethod: PaymentMethod | null;
  /** Last day to pay agreed with the customer; null: the travel date. */
  payBefore: DateOnly | null;
  passengers: string | null;
  attachmentFileId: string | null;
  attachmentFile: StoredFileSummary | null;
  createdAt: Timestamp;
  createdById: string | null;
  /** Null for bookings made before step 14, or when that user was deleted. */
  createdBy: { id: string; name: string } | null;
  shiftId: string | null;
}

/** GET /bookings/summary: what the dashboard and the search need. */
export type BookingSummary = Pick<
  Booking,
  "id" | "reference" | "customerId" | "customerName" | "phone" | "type" | "pnr" | "date" | "status" | "amount" | "paidAmount" | "createdAt"
>;

/** GET /bookings/stats. */
export interface BookingStats {
  bookedToday: number;
  pending: number;
  /** Still to be paid, over bookings that are not cancelled. */
  outstanding: number;
  /** The part of it whose last day to pay is past. */
  late: number;
}

// --- Finance --------------------------------------------------------------

/** One line of the ledger. */
export interface FinanceTransaction {
  id: string;
  /** Voucher number, e.g. "F-2026-0001". */
  reference: string;
  agencyId: string;
  branchId: string | null;
  type: TransactionType;
  /** The day written on the voucher. */
  date: DateOnly;
  /** The day the money counts in totals: `date`, or the day a cheque cleared; null when it does not count. */
  countedOn: DateOnly | null;
  category: TransactionCategory;
  amount: number;
  /** Purchase cost behind an income line; left out without the 'booking.cost' right. */
  cost?: number;
  method: PaymentMethod;
  status: TransactionStatus;
  statusChangedAt: Timestamp | null;
  /** Why it was voided, or what the bank said. */
  statusNote: string | null;
  /** Number outside the app (invoice, cheque), or the booking it pays. */
  ref: string | null;
  notes: string | null;
  /** Entries written by the app: `notes` in French (`notes` is in Arabic). Show them with `useNotes`. */
  notesFr: string | null;
  supplierName: string | null;
  customerId: string | null;
  createdAt: Timestamp;
  shiftId: string | null;
  source: LedgerSource;
  bookingId: string | null;
  umrahBookingId: string | null;
}

/** GET /finance and /finance/:id: an entry with the names it refers to. */
export interface LedgerEntry extends FinanceTransaction {
  customer: { id: string; name: string } | null;
  /** Null for entries made before step 14, or when that user was deleted. */
  createdBy: { id: string; name: string } | null;
  statusChangedBy: { id: string; name: string } | null;
  /** Where the money was received; `booking.branch` is the branch of the booking it pays, and may differ. */
  branch: BranchName | null;
  /** The payer's name as typed on the booking, which may have no customer file. */
  booking: { customerName: string; branch: BranchName | null } | null;
  umrahBooking: { packageId: string; branch: BranchName | null } | null;
  /** This person may cancel it now. */
  mayVoid: boolean;
}

/** The entry a payment or a refund wrote, sent back with it so its receipt can be printed at once. */
export type Receipt = Omit<LedgerEntry, "mayVoid">;

/** The answer of a payment, and of a booking made with one; null when no money moved. */
export interface WithReceipt {
  receipt: Receipt | null;
}

export interface BranchName {
  id: string;
  name: string;
}

/** GET /finance/payments/:bookingId: a booking's balance with its payments and refunds, latest first. */
export interface BookingPayments {
  total: number;
  paidAmount: number;
  remaining: number;
  /** The part of `paidAmount` the bank has not cleared yet. */
  pendingAmount: number;
  /** Promised to the customer and not given back yet. */
  refundDue: number;
  everPaid: boolean;
  /** Null for Umrah. */
  status: BookingStatus | null;
  /** For another branch's booking, only those this person may read. */
  entries: LedgerEntry[];
}

/** GET /bookings/departures: a booking that leaves within seven days, today included. */
export interface Departure extends Pick<Booking, "id" | "reference" | "customerId" | "customerName" | "type" | "destination" | "returnDate" | "status"> {
  date: DateOnly;
  remaining: number;
  /** On the customer's file; null without one. */
  passportExpiry: DateOnly | null;
  passportRenewing: boolean;
}

/** Sums over entries that count (confirmed ones). */
export interface FinanceTotals {
  income: number;
  expense: number;
  net: number;
}

/** GET /finance/stats: the finance page header. */
export interface FinanceStats extends FinanceTotals {
  balances: { cash: number; bank: number; baridiMob: number };
  /** Cheques and transfers the bank has not cleared yet. */
  pending: { amount: number; count: number };
}

/** GET /finance/report (agency admins). */
export interface FinanceReport extends FinanceTotals {
  from: DateOnly;
  to: DateOnly;
  categories: Array<{ type: TransactionType; category: TransactionCategory; amount: number; count: number }>;
  methods: Array<{ method: PaymentMethod } & FinanceTotals>;
}

/** One line of the profit report; `key` is null for "other services", "unknown" or "no branch". */
export interface ProfitLine {
  key: string | null;
  /** Programme, employee or branch name; services are named by the page. */
  label?: string | null;
  bookings: number;
  sales: number;
  costs: number;
  profit: number;
  withoutCost: number;
}

/** GET /finance/profits: what the bookings made in a period sold and cost, then the period's result. */
export interface ProfitReport {
  from: DateOnly;
  to: DateOnly;
  groupBy: ProfitGroup;
  lines: ProfitLine[];
  total: ProfitLine;
  /** Bookings without a cost: all counted, the largest named. */
  withoutCost: {
    count: number;
    bookings: Array<{ kind: "booking" | "umrah"; id: string; reference: string; customerName: string; service: BookingType | "umrah"; packageId: string | null; sales: number }>;
  };
  /** Bookings not confirmed yet, so not counted. */
  pending: { count: number; amount: number };
  /** Income typed on the finance page, outside bookings. */
  otherIncome: { amount: number; categories: Array<{ category: TransactionCategory; amount: number; count: number }> };
  /** Expenses taken from the profit. */
  expenses: { amount: number; categories: Array<{ category: TransactionCategory; amount: number; count: number }> };
  /** Shown, not taken: their cost is already in the bookings. */
  supplierPayments: { amount: number; count: number };
  result: number;
}

/** GET /finance/debts: a booking with money still due, general or Umrah. The most urgent come first. */
/** The last time a customer was reminded of what they owe on a booking. */
export interface Reminded {
  at: Timestamp;
  channel: "call" | "whatsapp";
  /** Null once that person's account is gone. */
  by: { id: string; name: string } | null;
}

export interface Debt extends DueSummary {
  kind: "booking" | "umrah";
  id: string;
  reference: string;
  customerId: string | null;
  customerName: string;
  phone: string | null;
  /** Null for Umrah. */
  bookingType: BookingType | null;
  /** Destination, or the Umrah package's name. */
  title: string | null;
  packageId: string | null;
  date: DateOnly | null;
  total: number;
  paidAmount: number;
  /** The part of `paidAmount` the bank has not cleared yet. */
  pendingAmount: number;
  remaining: number;
  /** What is left to pay on each day, oldest first; empty when nothing gives a date. */
  dates: Array<{ dueOn: DateOnly; amount: number }>;
  paymentMethod: PaymentMethod | null;
  /** The booking's branch: any other may receive the money. */
  branch: BranchName | null;
  reminded: Reminded | null;
}

/** One booking on a customer's account, owed or not. */
export interface AccountBooking extends Debt {
  /** Null for Umrah, which has no status of its own. */
  status: BookingStatus | null;
  /** Pilgrims still on an Umrah booking; null for the others. */
  places: number | null;
  /** Promised to the customer and not given back yet. */
  refundDue: number;
  createdAt: Timestamp;
}

/** GET /finance/customers/:id: everything one customer booked and paid, in every branch. `late` and `next` add up all their bookings. */
export interface CustomerAccount extends DueSummary {
  /** What is still owed first, the most urgent on top; then the rest, newest first. */
  bookings: AccountBooking[];
  /** What they pay in all, fees kept on cancelled bookings included. */
  total: number;
  paid: number;
  /** The part of `paid` the bank has not cleared yet. */
  pending: number;
  remaining: number;
  refundDue: number;
  /** Their payments and refunds, latest first: those this person may read. */
  entries: LedgerEntry[];
  /** How many are left out: recorded in another branch or by a colleague. */
  hidden: number;
}

/** GET /finance/overview: the dashboard's money. Refunds are taken off what was collected. */
export interface FinanceOverview {
  /** In the period asked for. */
  collected: number;
  collectedThisMonth: number;
  /** The last 7 days, oldest first. */
  days: Array<{ date: DateOnly; collected: number }>;
  topCustomers: Array<{ id: string; name: string; phone: string | null; paid: number }>;
  recent: Array<Pick<FinanceTransaction, "id" | "reference" | "type" | "category" | "status" | "amount" | "date" | "notes" | "notesFr">>;
}

export interface DayTill {
  id: string;
  openedAt: Timestamp;
  /** Null: not closed that day; `gap` too. */
  closedAt: Timestamp | null;
  /** Counted less expected: below zero, money is missing. */
  gap: number | null;
  gapReason: string | null;
  branch: BranchName | null;
}

export interface DayFigures {
  /** Confirmed bookings made that day, Umrah included. */
  bookings: number;
  sales: number;
  /** Bookings made that day and not confirmed yet: not in `sales`. */
  toConfirm: number;
  collected: number;
  /** Cheques and transfers the bank has not cleared: not in `collected`. */
  waiting: number;
  givenBack: number;
}

/** GET /finance/day: what each person did in a day. */
export interface FinanceDay {
  date: DateOnly;
  /** `employee` is null for an account that is gone. */
  lines: Array<DayFigures & { employee: { id: string; name: string } | null; tills: DayTill[] }>;
  total: DayFigures & { missing: number; extra: number };
}

// --- Umrah ----------------------------------------------------------------

/** One hotel stay of a programme. Everything but the city may be unknown. */
export interface UmrahStay {
  id: string;
  city: StayCity;
  /** The city's name when `city` is "other". */
  otherCity: string | null;
  hotel: string | null;
  arrival: DateOnly | null;
  nights: number | null;
  /** Metres to the Haram, in Makkah and Madinah. */
  distance: number | null;
  meals: StayMeals | null;
}

/** What happens on one day of the trip; day 1 is the day of departure. */
export interface UmrahDay {
  day: number;
  details: string;
}

/** A part of a price: a percentage, or an amount per person. */
export interface PriceShare {
  unit: ShareUnit;
  value: number;
}

/** What is kept from someone who withdraws with fewer than `days` days left; null: from the booking on. */
export interface CancellationStep extends PriceShare {
  days: number | null;
}

/** Payment and cancellation terms of a programme (backend: umrah-terms.ts). */
export interface OfferTerms {
  /** Per person, asked for when booking. */
  deposit: PriceShare | null;
  /** The balance is due this many days before the departure. */
  balanceDays: number | null;
  /** In how many payments the rest is paid after the deposit, one a month until the balance date. Null: in one. */
  payments: number | null;
  /** From the earliest to the latest. */
  steps: CancellationStep[];
}

/** The terms with the agency's rules: of today on a programme, of the day it was made on a booking. */
export interface AgreedTerms extends OfferTerms {
  base: CancellationBase;
  claim: CancellationClaim;
}

export type FlightDirection = "outbound" | "return";

/** One plane, take-off to landing. Dates and times are those of each airport. */
export interface FlightLeg {
  airline: string | null;
  number: string | null;
  origin: string;
  destination: string;
  date: DateOnly;
  departureTime: string | null;
  arrivalTime: string | null;
  /** Days between the take-off and the landing. */
  arrivalDays: number;
}
/** The planes there and the planes back, each in the order they are taken. */
export type FlightLegs = Record<FlightDirection, FlightLeg[]>;

/** A flight as a programme on it shows it. */
export interface ProgrammeFlight extends FlightLegs {
  id: string;
  /** Null when the agency does not count them. */
  seats: number | null;
  /** By every programme on this flight; infants travel without a seat. */
  taken: number;
}

/** A flight as its own page shows it, with the programmes that travel on it. */
export interface UmrahFlight extends ProgrammeFlight {
  notes: string | null;
  departure: DateOnly;
  returnDate: DateOnly;
  season: number;
  programmes: Array<
    Pick<UmrahPackage, "id" | "name" | "status" | "booked" | "infants"> & {
      /** The hotel stay that no longer fits the flight's dates, in words. */
      problem: string | null;
    }
  >;
}

export interface UmrahPackage {
  id: string;
  agencyId: string;
  branchId: string | null;
  name: string;
  status: PackageStatus;
  flightId: string | null;
  /** The airline, dates, times and airports below are then the flight's; without one they are typed. */
  flight: ProgrammeFlight | null;
  airline: string | null;
  departure: DateOnly | null;
  departureTime: string | null;
  departurePort: string | null;
  returnDate: DateOnly | null;
  returnTime: string | null;
  arrivalPort: string | null;
  capacity: number;
  /** Seats taken; infants travel without one. */
  booked: number;
  infants: number;
  /** What it can still sell: its own seats, as long as the plane it may share has as many. */
  freeSeats: number;
  /** Money was recorded on its bookings, even if all was refunded since: it can be closed, not deleted. */
  everPaid: boolean;
  /** Price per person: an adult by room type, the others whatever the room. Null or 0 when it is not sold. */
  priceQuint: number | null;
  priceQuad: number | null;
  priceTriple: number | null;
  priceDouble: number | null;
  priceSingle: number | null;
  priceChildBed: number | null;
  priceChildNoBed: number | null;
  priceInfant: number | null;
  /** Costs per person, the hotel's by room type; left out without the 'profit.view' right. */
  costFlight?: number | null;
  costFlightInfant?: number | null;
  costVisa?: number | null;
  costHotelQuint?: number | null;
  costHotelQuad?: number | null;
  costHotelTriple?: number | null;
  costHotelDouble?: number | null;
  costHotelSingle?: number | null;
  /** Hijri year of the Umrah season (lib/umrah/season.ts). */
  season: number;
  /** In the order of the trip. */
  stays: UmrahStay[];
  guideName: string | null;
  /** The guide's Algerian number, and the one used there: printed on the badges. */
  guidePhone: string | null;
  guidePhoneSaudi: string | null;
}

/** GET /umrah/summary: what the dashboard and the search need. */
export type UmrahPackageSummary = Pick<UmrahPackage, "id" | "name" | "status" | "departure" | "capacity" | "booked" | "infants">;

/** One line of the manifest; personal details come from the pilgrim's own customer file. */
export interface Pilgrim {
  id: string;
  packageId: string;
  bookingId: string;
  customerId: string;
  name: string;
  nameLatin: string | null;
  /** Null on files older than the split of names. */
  firstName: string | null;
  lastName: string | null;
  firstNameLatin: string | null;
  lastNameLatin: string | null;
  fatherName: string | null;
  fatherNameLatin: string | null;
  grandfatherName: string | null;
  grandfatherNameLatin: string | null;
  /** National identity number. */
  nin: string | null;
  profession: string | null;
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  /** A relative to call about this person during a trip. */
  contactName: string | null;
  contactPhone: string | null;
  gender: Gender | null;
  dateOfBirth: DateOnly | null;
  placeOfBirth: string | null;
  nationality: string | null;
  passport: string | null;
  passportIssue: DateOnly | null;
  passportExpiry: DateOnly | null;
  /** A new passport was asked for. */
  passportRenewing: boolean;
  passportExpected: DateOnly | null;
  /** Vaccine against meningitis (ACWY). */
  meningitisDate: DateOnly | null;
  /** Null when the certificate does not say. */
  meningitisType: MeningitisType | null;
  address: string | null;
  commune: string | null;
  wilaya: string | null;
  /** ONPO, insurance, Nusuk and visa; one that is not there was not started. */
  steps: Partial<Record<FollowUpStep, PilgrimStep>>;
  kind: PilgrimKind;
  /** What they paid for; no effect for those without a bed. Where they sleep is in the programme's `rooms`. */
  roomType: RoomType;
  busNumber: string | null;
  /** The person they travel with, on the same programme. */
  mahramId: string | null;
  /** What the mahram is to them; without `mahramId`, the one chosen has withdrawn. */
  mahramRelation: MahramRelation | null;
  /** The mahram typed on the customer's file, in free text. */
  mahramNote: { name: string; relation: string | null } | null;
  /** Their family on the customers page (lib/family.ts). */
  familyId: string | null;
  familyRelation: string | null;
  /** Their photo, for the badge. */
  photoFileId: string | null;
  /** When each picture of the customer's file was uploaded; null: not there. */
  scans: { photo: Timestamp | null; passport: Timestamp | null; vaccine: Timestamp | null };
  /** Papers kept in the agency's folder: since when staff hold them, and who said so. */
  contractSignedAt: Timestamp | null;
  contractSignedBy: string | null;
  /** The parents' authorisation, for a minor who travels without them. */
  parentalConsentAt: Timestamp | null;
  parentalConsentBy: string | null;
  /** Agreed when booking. */
  price: number;
}

/** Places sold together: one payer, one balance. */
/** A payment agreed for a day, and the part of it already paid. */
export interface Instalment {
  dueOn: DateOnly;
  amount: number;
  paid: number;
}

/** What should have been paid already and since when, and what comes next. */
export interface DueSummary {
  late: { amount: number; since: DateOnly } | null;
  next: { amount: number; dueOn: DateOnly } | null;
}

export interface UmrahBooking extends DueSummary {
  id: string;
  /** Number shown to staff and customers, e.g. "U-2026-0001". */
  reference: string;
  packageId: string;
  customerId: string;
  customer: {
    id: string;
    name: string;
    nameLatin: string | null;
    phone: string | null;
    passport: string | null;
    address: string | null;
    commune: string | null;
    wilaya: string | null;
  };
  /** Pilgrims still on it; 0 when all withdrew. */
  places: number;
  /** The pilgrims' prices plus the cancellation fees. */
  total: number;
  paidAmount: number;
  /** The part of `paidAmount` the bank has not cleared yet (cheques). */
  pendingAmount: number;
  remaining: number;
  /** Money kept when pilgrims withdrew. */
  cancellationFees: number;
  /** The part of it that still has to be given back to the customer. */
  refundDue: number;
  paymentStatus: BookingPaymentStatus;
  /** Method of the last payment or refund. */
  paymentMethod: PaymentMethod | null;
  notes: string | null;
  /** The terms it follows; null when there are none. */
  terms: AgreedTerms | null;
  /** The deposit asked for those still on it; 0 without one. */
  deposit: number;
  /** The last day to pay the balance. */
  balanceDue: DateOnly | null;
  /** They add up to `total`, oldest first. Empty when nothing gives a date. */
  instalments: Instalment[];
  /** What the terms keep from each pilgrim (by id) who would withdraw today, and the step that says so. Null when they do not say. */
  withdrawal: { step: CancellationStep | null; fees: Record<string, number> } | null;
  createdAt: Timestamp;
  createdBy: { id: string; name: string } | null;
}

/** A room of one hotel of a programme. Everyone has one at most in each hotel. */
export interface UmrahRoom {
  id: string;
  stayId: string;
  /** Its place in the hotel's list, from 1: its name until the hotel gives a number. */
  position: number;
  roomType: RoomType;
  number: string | null;
  pilgrimIds: string[];
}

/** GET /umrah/:id. */
export interface UmrahPackageDetail extends UmrahPackage {
  /** Days with something to say, in order. */
  days: UmrahDay[];
  /** What the price covers and what it does not, one line each. */
  included: string[];
  excluded: string[];
  terms: AgreedTerms | null;
  bookings: UmrahBooking[];
  pilgrims: Pilgrim[];
  /** Hotel after hotel, in the order of the trip. */
  rooms: UmrahRoom[];
}

/** GET /umrah/bookings: every balance with the travellers' names. */
export interface UmrahBookingSummary
  extends Pick<UmrahBooking, "id" | "reference" | "customerId" | "total" | "paidAmount" | "remaining" | "createdAt"> {
  customerName: string;
  phone: string | null;
  package: { id: string; name: string; departure: DateOnly | null };
  pilgrims: Array<{ name: string; passport: string | null }>;
}

/** GET /umrah/stats: the Umrah page header, for one season or all of them. */
export interface UmrahStats {
  /** Packages open for booking, and their free seats. */
  open: number;
  freeSeats: number;
  pilgrims: number;
  /** Still to be paid, over every booking. */
  outstanding: number;
}

// --- Till shifts ----------------------------------------------------------

export interface TillShift {
  id: string;
  agencyId: string;
  branchId: string | null;
  userId: string;
  openedAt: Timestamp;
  closedAt: Timestamp | null;
  startingCash: number;
  actualEndingCash: number | null;
  expectedEndingCash: number | null;
  discrepancy: number | null;
  /** Why the counted cash was not what was expected. */
  gapReason: string | null;
  status: "OPEN" | "CLOSED";
}

/** GET /shifts: past and open shifts, with who ran them. */
export interface ShiftSummary extends TillShift {
  user: { name: string } | null;
  branch: { name: string } | null;
}

/** GET /shifts/status: the caller's open till, and what the agency wants without one ("none": it does not use tills). */
export interface TillStatus {
  shift: { id: string; branchId: string | null } | null;
  rule: CashRule | "none";
}

/** GET /shifts/current and /shifts/:id: a shift, its entries, and the cash that should be (or should have been) in the drawer. */
export interface ShiftDetail extends TillShift {
  user: { name: string } | null;
  branch: BranchName | null;
  cashIn: number;
  cashOut: number;
  /** Starting cash plus cash in, less cash out. */
  expectedCash: number;
  financeTransactions: ShiftEntry[];
}

/** One entry of a till shift. */
export type ShiftEntry = Pick<
  FinanceTransaction,
  "id" | "reference" | "type" | "category" | "amount" | "method" | "status" | "statusNote" | "notes" | "ref" | "createdAt"
> & {
  /** Cancelled once the till was closed: it still counts in what was expected that day. */
  cancelledAfter: boolean;
};

// --- Activity -------------------------------------------------------------

export interface ActivityEntry {
  id: string;
  agencyId: string;
  branchId: string | null;
  userId: string;
  action: string;
  details: string;
  createdAt: Timestamp;
  user: { name: string; role: Role } | null;
}

// --- Reference data -------------------------------------------------------

export interface Airline {
  id: string;
  name: string;
  code: string | null;
}

export interface Hotel {
  id: string;
  name: string;
  city: string;
}

export interface Airport {
  id: string;
  name: string;
  code: string;
}

// --- Platform admin -------------------------------------------------------

export interface AgencySummary {
  id: string;
  name: string;
  subdomain: string;
  plan: PlanName;
  subscriptionEnd: Timestamp | null;
  isActive: boolean;
  createdAt: Timestamp;
  settings: Omit<AgencySettings, "logoFile"> | null;
  /** The agency's admins; `twoFactorEnabledAt` null: two-step sign-in off. */
  users: { id: string; name: string; email: string; twoFactorEnabledAt: Timestamp | null }[];
  /** An agency with `financeTransactions` can be suspended, not deleted. */
  _count: { users: number; generalBookings: number; customers: number; umrahPackages: number; financeTransactions: number };
}

/** One of the signed-in user's quick tasks (dashboard). */
export interface UserTask {
  id: string;
  text: string;
  done: boolean;
  createdAt: Timestamp;
}
