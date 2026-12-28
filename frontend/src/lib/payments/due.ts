import { addDays, businessToday } from "../format.ts";
import type { Debt, DueSummary } from "../api/types";

/**
 * Money owed, by date (phase 2, piece 6): what is late, what is due soon, and
 * the last day to pay a booking. The API works out the dates and has the last
 * word (backend: common/payment-due.ts, bookings/booking-rules.ts). Days are
 * "YYYY-MM-DD", which compares as text.
 */

/** "Due soon" looks this far ahead. The texts name it too (finance.debts, dashboard.due). */
export const DUE_SOON_DAYS = 7;

export const isDueSoon = (dueOn: string, today: string) => dueOn >= today && dueOn <= addDays(today, DUE_SOON_DAYS);

/** What to ask for first: all that is late, or the next payment. Null when nothing has a date. */
export function askedNow({ late, next }: DueSummary): { dueOn: string; amount: number; late: boolean } | null {
  if (late) return { amount: late.amount, dueOn: late.since, late: true };
  return next && { ...next, late: false };
}

// ---------------------------------------------------------------------------
// The debts list

export type DebtFilter = "all" | "late" | "soon" | "leaving";

type DatedDebt = Pick<Debt, "remaining" | "late" | "dates" | "date">;

const centimes = (amount: number) => Math.round(amount * 100);

/**
 * The debts behind each filter, in the same order, with what they add up to.
 * One with several dates can be both late and due soon; each group only counts
 * its own part.
 */
export function debtGroups<T extends DatedDebt>(debts: readonly T[], today: string): Record<DebtFilter, { debts: T[]; amount: number }> {
  const group = (amountOf: (debt: T) => number) => {
    const inGroup = debts.filter((debt) => amountOf(debt) > 0);
    return { debts: inGroup, amount: inGroup.reduce((sum, debt) => sum + amountOf(debt), 0) / 100 };
  };
  return {
    all: group(({ remaining }) => centimes(remaining)),
    late: group(({ late }) => centimes(late?.amount ?? 0)),
    soon: group(({ dates }) => dates.filter(({ dueOn }) => isDueSoon(dueOn, today)).reduce((sum, { amount }) => sum + centimes(amount), 0)),
    // Whatever the last day to pay: after they have left, it is hard to collect.
    leaving: group(({ date, remaining }) => (date !== null && date >= today && date <= addDays(today, 1) ? centimes(remaining) : 0)),
  };
}

// ---------------------------------------------------------------------------
// Who to call

/** Someone reminded is left alone this long; then, still not paid, they come back up (decided 2026-12-28). The texts name it too. */
export const REMINDED_DAYS = 3;

const remindedLately = ({ reminded }: Pick<Debt, "reminded">, today: string) =>
  reminded !== null && businessToday(new Date(reminded.at)) > addDays(today, -REMINDED_DAYS);

/** Late or due soon, in the same order (the most urgent first); those reminded lately after the others. */
export function callOrder<T extends DatedDebt & Pick<Debt, "reminded">>(debts: readonly T[], today: string): T[] {
  const { late, soon } = debtGroups(debts, today);
  const toCall = debts.filter((debt) => late.debts.includes(debt) || soon.debts.includes(debt));
  return [...toCall.filter((debt) => !remindedLately(debt, today)), ...toCall.filter((debt) => remindedLately(debt, today))];
}

// ---------------------------------------------------------------------------
// The last day to pay a flight, hotel, visa or transport booking

/** "" when empty. */
export interface PayDates {
  payBefore: string;
  /** The travel date. */
  date: string;
}

/** The last day to pay: the one agreed, or else the travel date. */
export const lastDayToPay = ({ payBefore, date }: PayDates) => payBefore || date;

/**
 * What is wrong with a "pay before" date: already past, or after the trip,
 * which only a manager may accept. A date that was already so on the stored
 * booking (`before`) can stay when something else changes.
 */
export function payBeforeProblem({ payBefore, date }: PayDates, before: PayDates | null, today: string): "past" | "afterTrip" | null {
  if (!payBefore) return null;
  const kept = before?.payBefore === payBefore;
  if (!kept && payBefore < today) return "past";
  const isAfter = (trip: string) => trip !== "" && payBefore > trip;
  return isAfter(date) && !(kept && isAfter(before.date)) ? "afterTrip" : null;
}
