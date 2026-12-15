/**
 * Shapes of what the API returns, as the browser receives them (JSON):
 * money is a number, date-only fields are "YYYY-MM-DD", timestamps are ISO
 * strings (see the backend's ResponseSerializerInterceptor).
 *
 * Hand-written from the backend's Prisma schema and services. The coded
 * value lists live in ./values.ts and are checked against the backend by a
 * contract test.
 */
import type * as V from "./values";

type ValueOf<T extends readonly string[]> = T[number];

export type Role = ValueOf<typeof V.ROLES>;
export type PlanName = ValueOf<typeof V.PLAN_NAMES>;
export type CustomerType = ValueOf<typeof V.CUSTOMER_TYPES>;
export type Gender = ValueOf<typeof V.GENDERS>;
export type BloodType = ValueOf<typeof V.BLOOD_TYPES>;
export type BookingType = ValueOf<typeof V.BOOKING_TYPES>;
export type BookingStatus = ValueOf<typeof V.BOOKING_STATUSES>;
export type BookingPaymentStatus = ValueOf<typeof V.BOOKING_PAYMENT_STATUSES>;
export type BookingSort = ValueOf<typeof V.BOOKING_SORTS>;
export type BookingPeriod = ValueOf<typeof V.BOOKING_PERIODS>;
export type BookingDateField = ValueOf<typeof V.BOOKING_DATE_FIELDS>;
export type PaymentMethod = ValueOf<typeof V.PAYMENT_METHODS>;
export type TransactionType = ValueOf<typeof V.TRANSACTION_TYPES>;
export type TransactionStatus = ValueOf<typeof V.TRANSACTION_STATUSES>;
export type LedgerSource = ValueOf<typeof V.LEDGER_SOURCES>;
export type PackageStatus = ValueOf<typeof V.PACKAGE_STATUSES>;
export type PackageSort = ValueOf<typeof V.PACKAGE_SORTS>;
export type RoomType = ValueOf<typeof V.ROOM_TYPES>;
export type VisaStatus = ValueOf<typeof V.VISA_STATUSES>;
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
  /** True while a platform admin is acting as this agency (GET /auth/me). */
  impersonated?: boolean;
}

/** POST /auth/login, /auth/register, /auth/refresh, and impersonation. */
export interface SessionResponse {
  access_token: string;
  user: SessionUser;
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
}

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
  logoFileId: string | null;
  logoFile: StoredFileSummary | null;
  currency: string;
  monthlyTarget: number;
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
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  type: CustomerType;
  tags: string[];
  joined: Timestamp;
  gender: Gender | null;
  address: string | null;
  wilaya: string | null;
  bloodType: BloodType | null;
  nationality: string | null;
  dateOfBirth: DateOnly | null;
  placeOfBirth: string | null;
  nin: string | null;
  passport: string | null;
  passportIssue: DateOnly | null;
  passportExpiry: DateOnly | null;
  mahramName: string | null;
  mahramRelation: string | null;
  healthIssues: string | null;
  notes: string | null;
  familyId: string | null;
  familyRelation: string | null;
  photoFileId: string | null;
  passportFileId: string | null;
  photoFile: StoredFileSummary | null;
  passportFile: StoredFileSummary | null;
  followUps: FollowUp[] | null;
}

/** GET /customers/summary: light fields for pickers and name lookups on other pages. */
export type CustomerSummary = Pick<
  Customer,
  "id" | "name" | "nameLatin" | "phone" | "passport" | "type" | "tags" | "familyId" | "familyRelation" | "joined"
>;

/** An Umrah trip the customer travels on, whoever pays (GET /customers/:id). */
export interface CustomerTrip {
  id: string;
  roomType: RoomType;
  visaStatus: VisaStatus;
  package: { id: string; name: string; departure: DateOnly | null; returnDate: DateOnly | null; status: PackageStatus };
}

/** An Umrah booking the customer pays for (GET /customers/:id). */
export interface CustomerUmrahBooking {
  id: string;
  reference: string;
  places: number;
  total: number;
  paidAmount: number;
  remaining: number;
  package: { id: string; name: string };
}

/** GET /customers/:id: the customer with their own payments and trips. */
export interface CustomerDetail extends Customer {
  financeTransactions: FinanceTransaction[];
  pilgrims: CustomerTrip[];
  umrahBookings: CustomerUmrahBooking[];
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

export interface Booking {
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
  cost: number;
  notes: string | null;
  /** Method of the last payment or refund. */
  paymentMethod: PaymentMethod | null;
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
}

// --- Finance --------------------------------------------------------------

export interface FinanceTransaction {
  id: string;
  agencyId: string;
  branchId: string | null;
  type: TransactionType;
  date: DateOnly;
  category: string;
  amount: number;
  cost: number;
  method: string;
  status: TransactionStatus;
  ref: string | null;
  notes: string | null;
  supplierName: string | null;
  customerId: string | null;
  createdAt: Timestamp;
  shiftId: string | null;
  source: LedgerSource;
  bookingId: string | null;
  umrahBookingId: string | null;
}

// --- Umrah ----------------------------------------------------------------

export interface UmrahPackage {
  id: string;
  agencyId: string;
  branchId: string | null;
  name: string;
  status: PackageStatus;
  flight: string | null;
  departure: DateOnly | null;
  departureTime: string | null;
  departurePort: string | null;
  returnDate: DateOnly | null;
  returnTime: string | null;
  arrivalPort: string | null;
  capacity: number;
  /** Places taken. */
  booked: number;
  /** Price per person; null or 0 when the package has no such room. */
  priceQuad: number | null;
  priceTriple: number | null;
  priceDouble: number | null;
  /** Cost per registered pilgrim. */
  costFlight: number | null;
  costHotel: number | null;
  costVisa: number | null;
  makkahHotel: string | null;
  madinahHotel: string | null;
  guideName: string | null;
}

/** GET /umrah/summary: what the dashboard and the search need. */
export type UmrahPackageSummary = Pick<UmrahPackage, "id" | "name" | "status" | "departure" | "capacity" | "booked">;

/** One line of the manifest; personal details come from the pilgrim's own customer file. */
export interface Pilgrim {
  id: string;
  packageId: string;
  bookingId: string;
  customerId: string;
  name: string;
  nameLatin: string | null;
  phone: string | null;
  whatsapp: string | null;
  gender: Gender | null;
  dateOfBirth: DateOnly | null;
  nationality: string | null;
  passport: string | null;
  passportExpiry: DateOnly | null;
  visaStatus: VisaStatus;
  visaNumber: string | null;
  roomType: RoomType;
  roomNumber: string | null;
  busNumber: string | null;
  /** Agreed when booking. */
  price: number;
}

/** Places sold together: one payer, one balance. */
export interface UmrahBooking {
  id: string;
  /** Number shown to staff and customers, e.g. "U-2026-0001". */
  reference: string;
  packageId: string;
  customerId: string;
  customer: { id: string; name: string; phone: string | null };
  /** Pilgrims still on it; 0 when all withdrew. */
  places: number;
  /** The pilgrims' prices plus the cancellation fees. */
  total: number;
  paidAmount: number;
  remaining: number;
  /** Money kept when pilgrims withdrew. */
  cancellationFees: number;
  paymentStatus: BookingPaymentStatus;
  /** Method of the last payment or refund. */
  paymentMethod: PaymentMethod | null;
  notes: string | null;
  createdAt: Timestamp;
  createdBy: { id: string; name: string } | null;
}

/** GET /umrah/:id. */
export interface UmrahPackageDetail extends UmrahPackage {
  bookings: UmrahBooking[];
  pilgrims: Pilgrim[];
}

/** GET /umrah/bookings: every balance with the travellers' names. */
export interface UmrahBookingSummary
  extends Pick<UmrahBooking, "id" | "reference" | "customerId" | "total" | "paidAmount" | "remaining" | "createdAt"> {
  customerName: string;
  phone: string | null;
  package: { id: string; name: string; departure: DateOnly | null };
  pilgrims: Array<{ name: string; passport: string | null }>;
}

/** GET /umrah/stats: the Umrah page header. */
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
  status: "OPEN" | "CLOSED";
}

/** GET /shifts: past and open shifts, with who ran them. */
export interface ShiftSummary extends TillShift {
  user: { name: string } | null;
}

/** GET /shifts/current: the open shift with what was recorded in it. */
export interface CurrentShift extends TillShift {
  financeTransactions: FinanceTransaction[];
  generalBookings: Booking[];
}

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
  users: { id: string; name: string; email: string }[];
  _count: { users: number; generalBookings: number; customers: number; umrahPackages: number };
}

/** Billing tables are not wired to the API yet (it returns empty lists). */
export interface SubscriptionPlan {
  id: string;
  name: string;
  displayName: string;
  price: number;
  features: unknown;
  maxBranches?: number;
  maxEmployees?: number;
}

export interface SubscriptionInvoice {
  id: string;
  agencyId: string;
  amount: number;
  planName: string;
  status: string;
  dueDate: Timestamp;
  createdAt: Timestamp;
  agency?: { name: string; settings?: { agencyName: string } | null } | null;
}

export interface Announcement {
  id: string;
  title: string;
  content: string;
  type: string;
  isActive?: boolean;
  createdAt: Timestamp;
}
