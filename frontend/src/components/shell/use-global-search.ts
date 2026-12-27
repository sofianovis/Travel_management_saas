"use client";

import { useTranslations } from "use-intl";
import { useBookingSummary, useCustomerSummary, useFinanceSearch, useUmrahBookings, useUmrahSummary } from "@/lib/api/queries";
import { isTrouble } from "@/lib/api/reading";
import { isolated, isolatedDay } from "@/lib/format";
import { useMoney } from "@/lib/i18n/use-money";
import { useNotes } from "@/lib/notes";

export type SearchKind = "customer" | "umrah" | "pilgrim" | "booking" | "entry";

export interface SearchResult {
  kind: SearchKind;
  id: string;
  title: string;
  subtitle: string;
  url: string;
}

const MAX_RESULTS = 10;
export const MIN_SEARCH_LENGTH = 2;

/**
 * Looks for `term` in every section. Ledger entries are searched by the
 * server; the other lists come from the shared cache (fetched on first use).
 */
export function useGlobalSearch(term: string): { results: SearchResult[]; pending: boolean; failed: boolean } {
  const t = useTranslations("shell.search");
  const labels = useTranslations("labels");
  const money = useMoney();
  const notes = useNotes();
  const enabled = term.length >= MIN_SEARCH_LENGTH;
  const customers = useCustomerSummary(enabled);
  const packages = useUmrahSummary(enabled);
  const umrahBookings = useUmrahBookings(enabled);
  const bookings = useBookingSummary(enabled);
  const finance = useFinanceSearch(term, enabled);
  if (!enabled) return { results: [], pending: false, failed: false };

  const lower = term.toLowerCase();
  const has = (value: string | null | undefined) => !!value && value.toLowerCase().includes(lower);
  const results: SearchResult[] = [];

  for (const c of customers.data ?? []) {
    if (has(c.name) || has(c.phone) || has(c.passport)) {
      results.push({
        kind: "customer",
        id: c.id,
        title: c.name,
        subtitle: c.phone ? isolated(c.phone) : t("noPhone"),
        url: `/customers?q=${encodeURIComponent(c.name)}`,
      });
    }
  }
  for (const p of packages.data ?? []) {
    if (has(p.name))
      results.push({
        kind: "umrah",
        id: p.id,
        title: p.name,
        subtitle: t("departure", { date: isolatedDay(p.departure ?? "—") }),
        url: `/hajj-umrah/${p.id}`,
      });
  }
  for (const b of umrahBookings.data ?? []) {
    const url = `/hajj-umrah/${b.package.id}`;
    if (has(b.reference)) {
      results.push({
        kind: "umrah",
        id: b.id,
        title: t("umrahBooking", { reference: isolated(b.reference) }),
        subtitle: `${isolated(b.customerName)} · ${isolated(b.package.name)}`,
        url,
      });
    }
    b.pilgrims.forEach((pilgrim, i) => {
      if (has(pilgrim.name) || has(pilgrim.passport)) {
        results.push({ kind: "pilgrim", id: `${b.id}-${i}`, title: pilgrim.name, subtitle: t("onTrip", { name: b.package.name }), url });
      }
    });
  }
  for (const b of bookings.data ?? []) {
    if (has(b.customerName) || has(b.pnr) || has(b.reference)) {
      results.push({
        kind: "booking",
        id: b.id,
        title: t("bookingOf", { type: labels(`bookingType.${b.type}`), customer: b.customerName }),
        subtitle: [b.reference, ...(b.pnr ? [b.pnr] : [])].map(isolated).join(" · "),
        url: `/bookings?q=${b.reference}`,
      });
    }
  }
  for (const entry of finance.data?.items ?? []) {
    results.push({
      kind: "entry",
      id: entry.id,
      title: notes(entry) || labels(`transactionCategory.${entry.category}`),
      subtitle: `${isolated(entry.reference)} · ${isolated(money(entry.amount))}`,
      url: `/finance?q=${entry.reference}`,
    });
  }

  const lists = [customers, packages, umrahBookings, bookings, finance];
  return {
    results: results.slice(0, MAX_RESULTS),
    pending: lists.some((query) => query.isPending),
    /** Not every section could be read: nothing found does not mean there is nothing. */
    failed: lists.some((query) => query.data === undefined && isTrouble(query.error)),
  };
}
