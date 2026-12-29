"use client";

/**
 * Shared reads through TanStack Query: each list is fetched once and
 * cached for every page and component that needs it (the navbar search,
 * the dashboard and the pages read the same customers, bookings...).
 * After a change, invalidate the lists it affects (see `useInvalidate`).
 *
 * The admin's branch filter is applied by apiFetch; changing it reloads
 * the page, so it is not part of the keys.
 */
import { keepPreviousData, useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { useCallback, useEffect, useRef } from "react";
import { toast } from "sonner";
import { runSave, type Save } from "../saving/save";
import { newAsker } from "../saving/questions";
import { tr } from "../i18n/browser";
import { api, ApiError, errorMessage } from "./client";
import { useKept } from "./reading";
import type {
  ActivityEntry,
  AgencySettings,
  AgencySummary,
  Airline,
  Airport,
  Booking,
  BookingDateField,
  BookingPayments,
  BookingPaymentStatus,
  BookingPeriod,
  BookingSort,
  BookingStats,
  BookingStatus,
  BookingSummary,
  BookingType,
  BranchRow,
  Customer,
  CustomerAccount,
  CustomerDetail,
  CustomerMatch,
  CustomerStats,
  CurrentUser,
  CustomerSummary,
  CustomerType,
  Debt,
  Departure,
  FinanceDay,
  FinanceOverview,
  FinanceReport,
  FinanceStats,
  FirstSteps,
  LedgerEntry,
  OverviewPeriod,
  PaymentMethod,
  TransactionSort,
  TransactionStatus,
  TransactionType,
  Hotel,
  Page,
  ProfitGroup,
  ProfitReport,
  ShiftDetail,
  ShiftSummary,
  StaffUser,
  TillStatus,
  TwoFactorStatus,
  UserTask,
  PackageSort,
  PackageStatus,
  UmrahBookingSummary,
  UmrahFlight,
  UmrahPackage,
  UmrahPackageDetail,
  UmrahPackageSummary,
  UmrahStats,
} from "./types";

export const queryKeys = {
  settings: ["settings"],
  branches: ["settings", "branches"],
  /** Under the settings: a branch renamed there is read again. */
  ownBranch: ["settings", "own-branch"],
  staff: ["settings", "users"],
  /** Not under the settings: any entry may finish a step, so every change refreshes it (useInvalidate). */
  firstSteps: ["first-steps"],
  /** Root of every customer query: invalidating it refreshes all of them. */
  customers: ["customers"],
  customerSummary: ["customers", "summary"],
  customerStats: ["customers", "stats"],
  /** Root of every booking query. */
  bookings: ["bookings"],
  bookingSummary: ["bookings", "summary"],
  bookingStats: ["bookings", "stats"],
  /** Root of every ledger query. */
  finance: ["finance"],
  financeStats: ["finance", "stats"],
  /** Root of every Umrah query. */
  umrah: ["umrah"],
  umrahSummary: ["umrah", "summary"],
  umrahBookings: ["umrah", "bookings"],
  umrahStats: ["umrah", "stats"],
  currentShift: ["shifts", "current"],
  tillStatus: ["shifts", "status"],
  shifts: ["shifts", "history"],
  activity: ["activity"],
  airlines: ["lookups", "airlines"],
  hotels: ["lookups", "hotels"],
  airports: ["lookups", "airports"],
  agencies: ["system-admin", "agencies"],
  tasks: ["tasks"],
  twoFactor: ["auth", "two-factor"],
} as const satisfies Record<string, QueryKey>;

/**
 * Lists a money change touches: a booking or Umrah payment writes to the
 * ledger, which the finance page, the open shift and the dashboard read.
 */
export const MONEY_KEYS: QueryKey[] = [
  queryKeys.finance,
  queryKeys.currentShift,
  queryKeys.tillStatus,
  queryKeys.shifts,
  queryKeys.activity,
];

/**
 * `over`: the window that saved can close. Saved, or left unsure by someone who
 * will look in the list. Never true once that window is gone: closing would then
 * close another one, opened since. `reason`: why it was refused, already said in a toast.
 */
export type ActionResult<T> = { ok: true; over: boolean; data: T } | { ok: false; over: boolean; reason?: string };

export interface ActionOptions {
  /** Toast shown on success. */
  success?: string;
  /** Lists to refetch once it is saved, or may be. */
  invalidate?: QueryKey[];
  /** Error toast when the API gives no message. */
  fallback?: string;
  /** False for a button in a list: there is no window to go back to when a colleague changed the same thing. */
  inWindow?: boolean;
}

/** Long enough to read two sentences. */
const LONG_TOAST = { duration: 15_000 };

/**
 * Runs a change against the API and reports it: a toast with the API's
 * message on failure, an optional success toast, and the affected
 * lists refetched. Returns whether it worked, and the API's reply.
 *
 * What is sent through `save` can be sent again when no answer comes, and
 * never goes over a colleague's change: the person is asked, and the promise
 * waits for the end of it (docs/SAVING.md).
 */
export function useApiAction() {
  const invalidate = useInvalidate();
  const onScreen = useRef(true);
  useEffect(() => {
    onScreen.current = true;
    return () => void (onScreen.current = false);
  }, []);
  return useCallback(
    async <T,>(action: (save: Save) => Promise<T>, options: ActionOptions = {}): Promise<ActionResult<T>> => {
      const refresh = () => void (options.invalidate?.length && invalidate(...options.invalidate));
      const outcome = await runSave(action, api, newAsker(() => options.inWindow !== false && onScreen.current));
      const over = onScreen.current;
      switch (outcome.kind) {
        case "saved":
          if (options.success && !outcome.nothing) toast.success(options.success);
          refresh();
          return { ok: true, over, data: outcome.data };
        case "recorded":
          toast.success(tr("common.saving.recorded"), LONG_TOAST);
          refresh();
          return { ok: false, over };
        case "left":
          toast.warning(tr("common.saving.checkList"), LONG_TOAST);
          refresh();
          return { ok: false, over };
        case "back":
          refresh();
          return { ok: false, over: false };
        case "failed": {
          const { error } = outcome;
          const unsure = error instanceof ApiError && error.unsure;
          const reason = unsure ? tr("common.saving.checkFirst") : errorMessage(error, options.fallback);
          if (unsure) toast.warning(reason, LONG_TOAST);
          else toast.error(reason);
          // What is on screen may be older than what refused it.
          if (unsure || (error instanceof ApiError && error.status === 409)) refresh();
          return { ok: false, over: false, reason };
        }
      }
    },
    [invalidate],
  );
}

/** Returns a function that marks the given lists stale (they refetch where shown). */
export function useInvalidate() {
  const client = useQueryClient();
  return useCallback(
    (...keys: QueryKey[]) => Promise.all([...keys, queryKeys.firstSteps].map((queryKey) => client.invalidateQueries({ queryKey }))),
    [client],
  );
}

const list = <T,>(path: string) => () => api.get<T[]>(path);

/** Roles the API lets manage agency settings, branches and staff (its @AdminOnly). */
export const isAgencyAdmin = (user: { role: string } | null | undefined) => user?.role === "admin" || user?.role === "superadmin";

export const useAgencySettings = () =>
  useQuery({ queryKey: queryKeys.settings, queryFn: () => api.get<AgencySettings>("/settings") });

/** The first steps of a new agency; admins only, until they are put away. */
export const useFirstSteps = () =>
  useQuery({ queryKey: queryKeys.firstSteps, queryFn: () => api.get<FirstSteps>("/settings/first-steps"), staleTime: 0 });

export const useBranches = (enabled = true) =>
  useQuery({ queryKey: queryKeys.branches, queryFn: list<BranchRow>("/settings/branches"), enabled });

/** The staff member's own branch, by name: only admins may read the list of branches. */
export const useOwnBranch = (branchId: string | null, enabled: boolean) =>
  useQuery({ queryKey: [...queryKeys.ownBranch, branchId], queryFn: () => api.get<CurrentUser>("/auth/me"), enabled });

/** The signed-in user's two-step sign-in (Settings > My account). */
export const useTwoFactorStatus = () =>
  useQuery({ queryKey: queryKeys.twoFactor, queryFn: () => api.get<TwoFactorStatus>("/auth/two-factor") });

/** Active accounts, then former staff (`isActive: false`). */
export const useStaff = (enabled = true) =>
  useQuery({ queryKey: queryKeys.staff, queryFn: list<StaffUser>("/settings/users"), enabled });

/** Filters of the customers table; they also live in the page URL. */
export interface CustomerListParams {
  page: number;
  search: string;
  type: CustomerType | "";
  /** Only those whose passport ends soon, the first to end on top. */
  passport: "ending" | "";
}

/** One page of the customers table. The previous page stays on screen while the next loads. */
export const useCustomerPage = (params: CustomerListParams) =>
  useKept(
    useQuery({
      queryKey: [...queryKeys.customers, "page", params],
      queryFn: ({ signal }) =>
        api.get<Page<Customer>>("/customers", { query: { ...params }, signal }),
      placeholderData: keepPreviousData,
    }),
  );

/**
 * Every customer with light fields, for the pickers and name lookups of the
 * other pages until each moves to search-as-you-type (step 14).
 */
export const useCustomerSummary = (enabled = true) =>
  useQuery({ queryKey: queryKeys.customerSummary, queryFn: list<CustomerSummary>("/customers/summary"), enabled });

export const useCustomerStats = () =>
  useQuery({ queryKey: queryKeys.customerStats, queryFn: () => api.get<CustomerStats>("/customers/stats") });

/** One customer with their trips; idle while `id` is null. */
export const useCustomer = (id: string | null) =>
  useQuery({
    queryKey: [...queryKeys.customers, "detail", id],
    queryFn: () => api.get<CustomerDetail>(`/customers/${id}`),
    enabled: id !== null,
  });

/**
 * For the forms to warn before saving: who already holds this passport or
 * national number in the agency, and who looks like the same person. `except`
 * is the customer being edited. The API cleans the numbers as it does on save,
 * and refuses such a number anyway.
 */
export const useCustomerMatch = (typed: TypedPerson, except: string | null) =>
  useQuery({
    queryKey: [...queryKeys.customers, "match", typed, except],
    queryFn: ({ signal }) => api.get<CustomerMatch>("/customers/match", { query: { ...typed, except }, signal }),
    enabled: Object.values(typed).some((value) => value !== ""),
  });

/** What a form knows of the person being added; "" when not typed. */
export type TypedPerson = { passport?: string; nin?: string; name?: string; nameLatin?: string; phone?: string; dateOfBirth?: string };

/** Suggestions while typing a customer's name, phone or passport; idle under two characters. */
export const useCustomerSearch = (search: string) =>
  useQuery({
    queryKey: [...queryKeys.customers, "search", search],
    queryFn: ({ signal }) => api.get<Page<Customer>>("/customers", { query: { search, pageSize: 8 }, signal }),
    enabled: search.length >= 2,
    placeholderData: keepPreviousData,
  });

/** Filters of the bookings table; they also live in the page URL. "" means "all". */
export interface BookingListParams {
  page: number;
  search: string;
  type: BookingType | "";
  status: BookingStatus | "";
  paymentStatus: BookingPaymentStatus | "";
  /** Only the cancelled bookings with money still to give back. */
  toGiveBack: "yes" | "";
  period: BookingPeriod | "";
  /** The date `period` looks at. */
  dateField: BookingDateField;
  sort: BookingSort;
  direction: "asc" | "desc";
}

/** One page of the bookings table. The previous page stays on screen while the next loads. */
export const useBookingPage = (params: BookingListParams) =>
  useKept(
    useQuery({
      queryKey: [...queryKeys.bookings, "page", params],
      queryFn: ({ signal }) => api.get<Page<Booking>>("/bookings", { query: { ...params }, signal }),
      placeholderData: keepPreviousData,
    }),
  );

/** Every booking with light fields, for the dashboard and the navbar search. */
export const useBookingSummary = (enabled = true) =>
  useQuery({ queryKey: queryKeys.bookingSummary, queryFn: list<BookingSummary>("/bookings/summary"), enabled });

/** Who travels within seven days, today included. */
export const useDepartures = () => useQuery({ queryKey: [...queryKeys.bookings, "departures"], queryFn: list<Departure>("/bookings/departures") });

export const useBookingStats = () =>
  useQuery({ queryKey: queryKeys.bookingStats, queryFn: () => api.get<BookingStats>("/bookings/stats") });

/** Filters of the ledger table; they also live in the page URL. "" means "all". */
export interface FinanceListParams {
  page: number;
  search: string;
  type: TransactionType | "";
  status: TransactionStatus | "";
  method: PaymentMethod | "";
  /** Voucher dates, both included. */
  from: string;
  to: string;
  sort: TransactionSort;
  direction: "asc" | "desc";
}

/** One page of the ledger. The previous page stays on screen while the next loads. */
export const useFinancePage = (params: FinanceListParams) =>
  useKept(
    useQuery({
      queryKey: [...queryKeys.finance, "page", params],
      queryFn: ({ signal }) => api.get<Page<LedgerEntry>>("/finance", { query: { ...params }, signal }),
      placeholderData: keepPreviousData,
    }),
  );

/** The first entries matching a text, for the navbar search. */
export const useFinanceSearch = (search: string, enabled: boolean) =>
  useQuery({
    queryKey: [...queryKeys.finance, "search", search],
    queryFn: ({ signal }) => api.get<Page<LedgerEntry>>("/finance", { query: { search, pageSize: 5 }, signal }),
    enabled,
  });

export const useFinanceStats = () =>
  useQuery({ queryKey: queryKeys.financeStats, queryFn: () => api.get<FinanceStats>("/finance/stats") });

/** The dashboard's money. */
export const useFinanceOverview = (period: OverviewPeriod) =>
  useQuery({
    queryKey: [...queryKeys.finance, "overview", period],
    queryFn: () => api.get<FinanceOverview>("/finance/overview", { query: { period } }),
    placeholderData: keepPreviousData,
  });

/** What each person sold, collected and gave back on one day. Today when no date is given: the API's, so a page left open overnight moves on. */
export const useFinanceDay = (date?: string) =>
  useQuery({ queryKey: [...queryKeys.finance, "day", date ?? "today"], queryFn: () => api.get<FinanceDay>("/finance/day", { query: { date } }) });

/** Money in and out between two days (the 'profit.view' right). */
export const useFinanceReport = (from: string, to: string, enabled: boolean) =>
  useQuery({
    queryKey: [...queryKeys.finance, "report", from, to],
    queryFn: () => api.get<FinanceReport>("/finance/report", { query: { from, to } }),
    enabled,
    placeholderData: keepPreviousData,
  });

/** The profit report of a period (phase 1, piece 4). */
export const useProfitReport = (from: string, to: string, groupBy: ProfitGroup, enabled: boolean) =>
  useQuery({
    queryKey: [...queryKeys.finance, "profits", from, to, groupBy],
    queryFn: () => api.get<ProfitReport>("/finance/profits", { query: { from, to, groupBy } }),
    enabled,
    placeholderData: keepPreviousData,
  });

/**
 * Bookings with money still due: the branch's, or the whole agency's for one
 * customer or one exact booking number (any branch may receive that money).
 */
export const useDebts = (about: { customerId?: string; reference?: string } = {}, enabled = true) =>
  useQuery({
    queryKey: [...queryKeys.finance, "debts", about],
    queryFn: () => api.get<Debt[]>("/finance/debts", { query: about }),
    enabled,
  });

/** Everything one customer booked, owes and paid. */
export const useCustomerAccount = (id: string) =>
  useQuery({
    queryKey: [...queryKeys.finance, "customer", id],
    queryFn: () => api.get<CustomerAccount>(`/finance/customers/${id}`),
  });

/** One booking's balance and its payments. Read again each time a payment window opens: money moves behind it. */
export const useBookingPayments = (bookingId: string | null) =>
  useQuery({
    queryKey: [...queryKeys.finance, "payments", bookingId],
    queryFn: () => api.get<BookingPayments>(`/finance/payments/${bookingId}`),
    enabled: bookingId !== null,
    gcTime: 0,
  });

/** What is still due on one booking, general or Umrah; null once it is paid. */
export const useBookingDebt = (bookingId: string | null) =>
  useQuery({
    queryKey: [...queryKeys.finance, "debt", bookingId],
    queryFn: async () => (await api.get<Debt[]>("/finance/debts", { query: { bookingId: bookingId ?? undefined } }))[0] ?? null,
    enabled: bookingId !== null,
    // A receipt prints what is left now, never what was left when an earlier one was printed.
    gcTime: 0,
  });

/** Filters of the Umrah packages table; they also live in the page URL. "" means "all". */
export interface PackageListParams {
  page: number;
  search: string;
  /** Hijri year. */
  season: number | "";
  status: PackageStatus | "";
  sort: PackageSort;
  direction: "asc" | "desc";
}

/** One page of the packages table. The previous page stays on screen while the next loads. */
export const useUmrahPage = (params: PackageListParams) =>
  useKept(
    useQuery({
      queryKey: [...queryKeys.umrah, "page", params],
      queryFn: ({ signal }) => api.get<Page<UmrahPackage>>("/umrah", { query: { ...params }, signal }),
      placeholderData: keepPreviousData,
    }),
  );

/** One package with its bookings and manifest. */
export const umrahPackageKey = (id: string) => [...queryKeys.umrah, "detail", id];
export const useUmrahPackage = (id: string) =>
  useQuery({ queryKey: umrahPackageKey(id), queryFn: () => api.get<UmrahPackageDetail>(`/umrah/${encodeURIComponent(id)}`) });

/** Every package with light fields, for the dashboard and the navbar search. */
export const useUmrahSummary = (enabled = true) =>
  useQuery({ queryKey: queryKeys.umrahSummary, queryFn: list<UmrahPackageSummary>("/umrah/summary"), enabled });

/** Every Umrah booking with its balance, for debts, the dashboard and the navbar search. */
export const useUmrahBookings = (enabled = true) =>
  useQuery({ queryKey: queryKeys.umrahBookings, queryFn: list<UmrahBookingSummary>("/umrah/bookings"), enabled });

/** The numbers on top of the Umrah page, for one season or ("") all of them. */
export const useUmrahStats = (season: number | "") =>
  useQuery({
    queryKey: [...queryKeys.umrahStats, season],
    queryFn: () => api.get<UmrahStats>("/umrah/stats", { query: { season } }),
  });

/** The flights in the order they leave: those of a season, or those still to come on a day (`from`). */
export const useUmrahFlights = (query: { season?: number | ""; from?: string }) =>
  useQuery({
    queryKey: [...queryKeys.umrah, "flights", query],
    queryFn: () => api.get<UmrahFlight[]>("/umrah/flights", { query }),
  });

/** The seasons the agency has packages or flights in, latest first. */
export const useUmrahSeasons = () => useQuery({ queryKey: [...queryKeys.umrah, "seasons"], queryFn: list<number>("/umrah/seasons") });

/** The caller's open till shift, or null. */
export const useCurrentShift = (enabled = true) =>
  useQuery({
    queryKey: queryKeys.currentShift,
    // No open shift: the API answers with an empty body (null), and a query must not resolve to undefined.
    queryFn: async () => (await api.get<ShiftDetail | null>("/shifts/current")) ?? null,
    enabled,
  });

/** Whether the caller's till is open; read again by each window that takes cash. */
export const useTillStatus = () =>
  useQuery({ queryKey: queryKeys.tillStatus, queryFn: () => api.get<TillStatus>("/shifts/status"), staleTime: 0 });

/** One shift with its entries, open or closed. */
export const useShift = (id: string) =>
  useQuery({ queryKey: [...queryKeys.shifts, "one", id], queryFn: () => api.get<ShiftDetail>(`/shifts/${id}`) });

/** One page of the shift history. */
export const useShifts = (page: number) =>
  useKept(
    useQuery({
      queryKey: [...queryKeys.shifts, page],
      queryFn: () => api.get<Page<ShiftSummary>>("/shifts", { query: { page, pageSize: 10 } }),
      placeholderData: keepPreviousData,
    }),
  );

/** Filters of the activity log; they also live in the page URL. */
export interface ActivityListParams {
  page: number;
  search: string;
  userId: string;
  from: string;
  to: string;
}

/** One page of the agency's activity log (admins). */
export const useActivityPage = (params: ActivityListParams) =>
  useKept(
    useQuery({
      queryKey: [...queryKeys.activity, "page", params],
      queryFn: ({ signal }) => api.get<Page<ActivityEntry>>("/activity", { query: { ...params }, signal }),
      placeholderData: keepPreviousData,
    }),
  );

/** Reference lists change rarely: kept fresh for 10 minutes. */
const REFERENCE_STALE = 10 * 60_000;
export const useAirlines = () =>
  useQuery({ queryKey: queryKeys.airlines, queryFn: list<Airline>("/lookups/airlines"), staleTime: REFERENCE_STALE });
export const useHotels = () =>
  useQuery({ queryKey: queryKeys.hotels, queryFn: list<Hotel>("/lookups/hotels"), staleTime: REFERENCE_STALE });
export const useAirports = () =>
  useQuery({ queryKey: queryKeys.airports, queryFn: list<Airport>("/lookups/airports"), staleTime: REFERENCE_STALE });

export const useAgencies = () =>
  useQuery({ queryKey: queryKeys.agencies, queryFn: list<AgencySummary>("/system-admin/agencies") });

/** The signed-in user's own quick tasks: what is left first, newest first. */
export const useTasks = () => useQuery({ queryKey: queryKeys.tasks, queryFn: list<UserTask>("/tasks") });
