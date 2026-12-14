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
import { useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { useCallback } from "react";
import { toast } from "sonner";
import { api, errorMessage } from "./client";
import type {
  ActivityEntry,
  Announcement,
  AgencySettings,
  AgencySummary,
  Airline,
  Airport,
  Booking,
  Branch,
  CurrentShift,
  Customer,
  FinanceTransaction,
  Hotel,
  ShiftSummary,
  StaffUser,
  SubscriptionInvoice,
  SubscriptionPlan,
  UmrahPackage,
} from "./types";

export const queryKeys = {
  settings: ["settings"],
  branches: ["settings", "branches"],
  staff: ["settings", "users"],
  customers: ["customers"],
  bookings: ["bookings"],
  finance: ["finance"],
  umrah: ["umrah"],
  currentShift: ["shifts", "current"],
  shifts: ["shifts", "history"],
  activity: ["activity"],
  airlines: ["lookups", "airlines"],
  hotels: ["lookups", "hotels"],
  airports: ["lookups", "airports"],
  agencies: ["system-admin", "agencies"],
  announcements: ["system-admin", "announcements"],
  plans: ["system-admin", "plans"],
  platformInvoices: ["system-admin", "invoices"],
} as const satisfies Record<string, QueryKey>;

/**
 * Lists a money change touches: a booking or Umrah payment writes to the
 * ledger, which the finance page, the open shift and the dashboard read.
 */
export const MONEY_KEYS: QueryKey[] = [queryKeys.finance, queryKeys.currentShift, queryKeys.shifts, queryKeys.activity];

export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: unknown };

export interface ActionOptions {
  /** Toast shown on success. */
  success?: string;
  /** Lists to refetch on success. */
  invalidate?: QueryKey[];
  /** Error toast when the API gives no message. */
  fallback?: string;
}

/**
 * Runs a change against the API and reports it: a toast with the API's
 * (Arabic) message on failure, an optional success toast, and the affected
 * lists refetched. Returns whether it worked, and the API's reply.
 */
export function useApiAction() {
  const invalidate = useInvalidate();
  return useCallback(
    async <T,>(action: () => Promise<T>, options: ActionOptions = {}): Promise<ActionResult<T>> => {
      try {
        const data = await action();
        if (options.success) toast.success(options.success);
        if (options.invalidate?.length) void invalidate(...options.invalidate);
        return { ok: true, data };
      } catch (error) {
        toast.error(errorMessage(error, options.fallback));
        return { ok: false, error };
      }
    },
    [invalidate],
  );
}

/** Returns a function that marks the given lists stale (they refetch where shown). */
export function useInvalidate() {
  const client = useQueryClient();
  return useCallback(
    (...keys: QueryKey[]) => Promise.all(keys.map((queryKey) => client.invalidateQueries({ queryKey }))),
    [client],
  );
}

const list = <T,>(path: string) => () => api.get<T[]>(path);

/** Roles the API lets manage agency settings, branches and staff (its @AdminOnly). */
export const isAgencyAdmin = (user: { role: string } | null | undefined) => user?.role === "admin" || user?.role === "superadmin";

export const useAgencySettings = () =>
  useQuery({ queryKey: queryKeys.settings, queryFn: () => api.get<AgencySettings>("/settings") });

export const useBranches = (enabled = true) =>
  useQuery({ queryKey: queryKeys.branches, queryFn: list<Branch>("/settings/branches"), enabled });

export const useStaff = (enabled = true) =>
  useQuery({ queryKey: queryKeys.staff, queryFn: list<StaffUser>("/settings/users"), enabled });

export const useCustomers = (enabled = true) =>
  useQuery({ queryKey: queryKeys.customers, queryFn: list<Customer>("/customers"), enabled });

export const useBookings = (enabled = true) =>
  useQuery({ queryKey: queryKeys.bookings, queryFn: list<Booking>("/bookings"), enabled });

/** The ledger; `branchId` narrows it to one branch (finance page filter). */
export const useFinance = (enabled = true, branchId?: string) =>
  useQuery({
    queryKey: branchId ? [...queryKeys.finance, branchId] : queryKeys.finance,
    queryFn: () => api.get<FinanceTransaction[]>("/finance", { query: { branchId } }),
    enabled,
  });

export const useUmrahPackages = (enabled = true) =>
  useQuery({ queryKey: queryKeys.umrah, queryFn: list<UmrahPackage>("/umrah"), enabled });

/** The caller's open till shift, or null. */
export const useCurrentShift = (enabled = true) =>
  useQuery({
    queryKey: queryKeys.currentShift,
    // No open shift: the API answers with an empty body (null), and a query must not resolve to undefined.
    queryFn: async () => (await api.get<CurrentShift | null>("/shifts/current")) ?? null,
    enabled,
  });

export const useShifts = (enabled = true) =>
  useQuery({ queryKey: queryKeys.shifts, queryFn: list<ShiftSummary>("/shifts"), enabled });

export const useActivity = (enabled = true) =>
  useQuery({ queryKey: queryKeys.activity, queryFn: list<ActivityEntry>("/activity"), enabled });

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

export const useAnnouncements = () =>
  useQuery({ queryKey: queryKeys.announcements, queryFn: list<Announcement>("/system-admin/announcements") });
export const usePlans = () =>
  useQuery({ queryKey: queryKeys.plans, queryFn: list<SubscriptionPlan>("/system-admin/plans") });
export const usePlatformInvoices = () =>
  useQuery({ queryKey: queryKeys.platformInvoices, queryFn: list<SubscriptionInvoice>("/system-admin/invoices") });
