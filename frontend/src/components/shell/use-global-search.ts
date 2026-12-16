"use client";

import { useBookingSummary, useCustomerSummary, useFinanceSearch, useUmrahBookings, useUmrahSummary } from "@/lib/api/queries";
import { formatMoney } from "@/lib/format";
import { BOOKING_TYPE_LABELS, TRANSACTION_CATEGORY_LABELS } from "@/lib/labels";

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
export function useGlobalSearch(term: string): { results: SearchResult[]; pending: boolean } {
  const enabled = term.length >= MIN_SEARCH_LENGTH;
  const customers = useCustomerSummary(enabled);
  const packages = useUmrahSummary(enabled);
  const umrahBookings = useUmrahBookings(enabled);
  const bookings = useBookingSummary(enabled);
  const finance = useFinanceSearch(term, enabled);
  if (!enabled) return { results: [], pending: false };

  const lower = term.toLowerCase();
  const has = (value: string | null | undefined) => !!value && value.toLowerCase().includes(lower);
  const results: SearchResult[] = [];

  for (const c of customers.data ?? []) {
    if (has(c.name) || has(c.phone) || has(c.passport)) {
      results.push({ kind: "customer", id: c.id, title: c.name, subtitle: c.phone || "بدون رقم", url: `/customers?q=${encodeURIComponent(c.name)}` });
    }
  }
  for (const p of packages.data ?? []) {
    if (has(p.name)) results.push({ kind: "umrah", id: p.id, title: p.name, subtitle: `انطلاق: ${p.departure ?? "—"}`, url: `/hajj-umrah/${p.id}` });
  }
  for (const b of umrahBookings.data ?? []) {
    const url = `/hajj-umrah/${b.package.id}`;
    if (has(b.reference)) {
      results.push({ kind: "umrah", id: b.id, title: `حجز عمرة ${b.reference}`, subtitle: `${b.customerName} · ${b.package.name}`, url });
    }
    b.pilgrims.forEach((pilgrim, i) => {
      if (has(pilgrim.name) || has(pilgrim.passport)) {
        results.push({ kind: "pilgrim", id: `${b.id}-${i}`, title: pilgrim.name, subtitle: `في رحلة: ${b.package.name}`, url });
      }
    });
  }
  for (const b of bookings.data ?? []) {
    if (has(b.customerName) || has(b.pnr) || has(b.reference)) {
      results.push({
        kind: "booking",
        id: b.id,
        title: `حجز ${BOOKING_TYPE_LABELS[b.type]} - ${b.customerName}`,
        subtitle: [b.reference, b.pnr].filter(Boolean).join(" · "),
        url: `/bookings?q=${b.reference}`,
      });
    }
  }
  for (const t of finance.data?.items ?? []) {
    results.push({
      kind: "entry",
      id: t.id,
      title: t.notes || TRANSACTION_CATEGORY_LABELS[t.category],
      subtitle: `${t.reference} · ${formatMoney(t.amount)}`,
      url: `/finance?q=${t.reference}`,
    });
  }

  return {
    results: results.slice(0, MAX_RESULTS),
    pending: [customers, packages, umrahBookings, bookings, finance].some((query) => query.isPending),
  };
}
