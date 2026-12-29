"use client";

import { useTranslations } from "use-intl";
import { useBookingSummary, useCustomerSummary, useFinanceSearch, useUmrahBookings, useUmrahSummary } from "@/lib/api/queries";
import { isTrouble } from "@/lib/api/reading";
import { isolated, isolatedDay } from "@/lib/format";
import { useMoney } from "@/lib/i18n/use-money";
import { useNotes } from "@/lib/notes";
import { shareOut, textMatcher } from "@/lib/search-text";
import { packageHref } from "@/components/umrah/umrah-utils";

export type SearchKind = "customer" | "umrah" | "pilgrim" | "booking" | "entry";

export interface SearchResult {
  kind: SearchKind;
  id: string;
  title: string;
  subtitle: string;
  url: string;
}

const MAX_RESULTS = 12;
export const MIN_SEARCH_LENGTH = 2;

/**
 * Looks for `term` in every section. Ledger entries are searched by the
 * server; the other lists come from the shared cache (fetched on first use).
 * `found` counts those there was no room for too, except ledger entries the
 * server kept back.
 */
export function useGlobalSearch(term: string): { results: SearchResult[]; found: number; pending: boolean; failed: boolean } {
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
  if (!enabled) return { results: [], found: 0, pending: false, failed: false };

  const matches = textMatcher(term);
  // One list for each section, in the order they are shown.
  const [people, programmes, pilgrimages, sales, entries]: SearchResult[][] = [[], [], [], [], []];

  for (const c of customers.data ?? []) {
    if (matches([c.name, c.nameLatin, c.passport], [c.phone])) {
      people.push({
        kind: "customer",
        id: c.id,
        title: c.name,
        subtitle: c.phone ? isolated(c.phone) : t("noPhone"),
        url: `/customers/${c.id}`,
      });
    }
  }
  for (const p of packages.data ?? []) {
    if (matches([p.name]))
      programmes.push({
        kind: "umrah",
        id: p.id,
        title: p.name,
        subtitle: t("departure", { date: isolatedDay(p.departure ?? "—") }),
        url: packageHref(p.id),
      });
  }
  for (const b of umrahBookings.data ?? []) {
    if (matches([b.reference, b.customerName])) {
      pilgrimages.push({
        kind: "umrah",
        id: b.id,
        title: t("umrahBooking", { reference: isolated(b.reference) }),
        subtitle: `${isolated(b.customerName)} · ${isolated(b.package.name)}`,
        url: packageHref(b.package.id, { q: b.reference }),
      });
    }
    b.pilgrims.forEach((pilgrim, i) => {
      if (matches([pilgrim.name, pilgrim.passport])) {
        pilgrimages.push({
          kind: "pilgrim",
          id: `${b.id}-${i}`,
          title: pilgrim.name,
          subtitle: t("onTrip", { name: b.package.name }),
          url: packageHref(b.package.id, { tab: "manifest", q: pilgrim.passport ?? pilgrim.name }),
        });
      }
    });
  }
  for (const b of bookings.data ?? []) {
    if (matches([b.customerName, b.pnr, b.reference], [b.phone])) {
      sales.push({
        kind: "booking",
        id: b.id,
        title: t("bookingOf", { type: labels(`bookingType.${b.type}`), customer: b.customerName }),
        subtitle: [b.reference, ...(b.pnr ? [b.pnr] : [])].map(isolated).join(" · "),
        url: `/bookings?q=${b.reference}`,
      });
    }
  }
  for (const entry of finance.data?.items ?? []) {
    entries.push({
      kind: "entry",
      id: entry.id,
      title: notes(entry) || labels(`transactionCategory.${entry.category}`),
      subtitle: `${isolated(entry.reference)} · ${isolated(money(entry.amount))}`,
      url: `/finance?q=${entry.reference}`,
    });
  }

  const lists = [people, programmes, pilgrimages, sales, entries];
  const queries = [customers, packages, umrahBookings, bookings, finance];
  return {
    results: shareOut(lists, MAX_RESULTS),
    found: lists.reduce((sum, list) => sum + list.length, 0),
    pending: queries.some((query) => query.isPending),
    /** Not every section could be read: nothing found does not mean there is nothing. */
    failed: queries.some((query) => query.data === undefined && isTrouble(query.error)),
  };
}
