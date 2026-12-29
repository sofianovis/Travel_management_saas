import type { AgencySettings, DateOnly } from "@/lib/api/types";

/**
 * The agency's licence and insurance (phase 1, piece 5). Working without
 * either is not allowed, so the dashboard reminds the admin this many days
 * before the end date entered in Settings, and keeps reminding once it has
 * passed, until a new date is entered.
 */
export const EXPIRY_NOTICE_DAYS = 60;

export type ExpiringDocument = "licence" | "insurance";

export interface ExpiryNotice {
  document: ExpiringDocument;
  /** The end date entered in Settings, "YYYY-MM-DD". */
  date: DateOnly;
  /** Days from today to that date: 0 = today, negative = already passed. */
  days: number;
}

/** Calendar days from one "YYYY-MM-DD" to another (whole days, no time zone involved). */
const daysBetween = (from: DateOnly, to: DateOnly) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/** The licence and insurance that end within EXPIRY_NOTICE_DAYS of `today`, or have ended; soonest first. */
export function expiryNotices(settings: Pick<AgencySettings, "licenceExpiry" | "insuranceExpiry"> | undefined, today: DateOnly): ExpiryNotice[] {
  const ends: Array<[ExpiringDocument, DateOnly | null | undefined]> = [
    ["licence", settings?.licenceExpiry],
    ["insurance", settings?.insuranceExpiry],
  ];
  return ends
    .flatMap(([document, date]) => (date ? [{ document, date, days: daysBetween(today, date) }] : []))
    .filter((notice) => notice.days <= EXPIRY_NOTICE_DAYS)
    .sort((a, b) => a.days - b.days);
}
