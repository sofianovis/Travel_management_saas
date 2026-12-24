import { addDays, addMonths } from "../format.ts";
import type { DueSummary, Instalment } from "../api/types";

/**
 * Payment dates of an Umrah booking (phase 2, piece 6): what is proposed when
 * booking, and what staff type instead. The API proposes the same and has the
 * last word (backend: umrah-instalments.ts). Amounts are counted in centimes.
 */

/** The API's limits. */
export const MAX_PAYMENTS = 12;
export const MAX_ROWS = 24;
const FIRST_GAP_DAYS = 7;
/** Proposed amounts are whole thousands of dinars. */
const ROUND_TO = 1000 * 100;

export interface PlannedPayment {
  dueOn: string;
  amount: number;
}

const centimes = (amount: number) => Math.round(amount * 100);

/** In order, one line a day, without empty ones. */
function tidy(lines: readonly PlannedPayment[]): PlannedPayment[] {
  const byDay = new Map<string, number>();
  for (const { dueOn, amount } of lines) byDay.set(dueOn, (byDay.get(dueOn) ?? 0) + centimes(amount));
  return [...byDay]
    .filter(([, amount]) => amount > 0)
    .map(([dueOn, amount]) => ({ dueOn, amount: amount / 100 }))
    .sort((a, b) => (a.dueOn < b.dueOn ? -1 : 1));
}

/**
 * How to pay what is `left`: `now` (what is missing from the deposit) today,
 * then `count` payments, one a month, the last one on `until`. Empty without
 * that date.
 */
export function propose({
  left,
  now,
  count,
  from,
  until,
}: {
  left: number;
  now: number;
  count: number;
  from: string;
  until: string;
}): PlannedPayment[] {
  if (!until || left <= 0) return [];
  const today = Math.min(now, left);
  const days = Array.from({ length: count }, (_, i) => addMonths(until, i + 1 - count)).filter(
    (day) => day === until || day >= addDays(from, FIRST_GAP_DAYS),
  );
  let rest = centimes(left) - centimes(today);
  const share = Math.ceil(rest / days.length / ROUND_TO) * ROUND_TO;
  const payments = days.map((dueOn, i) => {
    const amount = i === days.length - 1 ? rest : Math.min(share, rest);
    rest -= amount;
    return { dueOn, amount: amount / 100 };
  });
  return tidy([{ dueOn: from, amount: today }, ...payments]);
}

// ---------------------------------------------------------------------------
// Typed by staff

/** A line as typed. The amount of the last one is never typed: it takes the rest, so the sum is always right. */
export interface PaymentRow {
  dueOn: string;
  amount: string;
}

export const toRows = (lines: readonly PlannedPayment[]): PaymentRow[] =>
  lines.length > 0 ? lines.map(({ dueOn, amount }) => ({ dueOn, amount: String(amount) })) : [{ dueOn: "", amount: "" }];

export type RowProblem = "date" | "past" | "sameDay" | "tooLate" | "amount";

export interface PlanRules {
  left: number;
  today: string;
  /** The day the terms ask for the balance, or the departure; "" when neither is known. */
  lastDay: string;
  /** Days already agreed: they can stay, even late. */
  agreed: readonly string[];
  /** The 'payment.extend' right. */
  mayExtend: boolean;
}

/** Whether a new date needs a manager's word. */
export const isPastLastDay = (dueOn: string, { lastDay, agreed }: Pick<PlanRules, "lastDay" | "agreed">) =>
  lastDay !== "" && dueOn > lastDay && !agreed.includes(dueOn);

/** What the typed lines mean, and what the API would refuse: null in `problems` for a good line. */
export function readRows(rows: readonly PaymentRow[], rules: PlanRules) {
  const { left, today, agreed, mayExtend } = rules;
  const typed = rows.slice(0, -1).map(({ amount }) => (/^\d+(\.\d{1,2})?$/.test(amount.trim()) ? centimes(Number(amount)) : 0));
  const rest = centimes(left) - typed.reduce((sum, amount) => sum + amount, 0);
  const problems = rows.map(({ dueOn }, i): RowProblem | null => {
    if (!dueOn) return "date";
    if (dueOn < today && !agreed.includes(dueOn)) return "past";
    if (rows.findIndex((row) => row.dueOn === dueOn) < i) return "sameDay";
    if (!mayExtend && isPastLastDay(dueOn, rules)) return "tooLate";
    return i < typed.length && typed[i] <= 0 ? "amount" : null;
  });
  return {
    lines: tidy(rows.map(({ dueOn }, i) => ({ dueOn, amount: (typed[i] ?? rest) / 100 }))),
    /** What the last line takes. */
    rest: rest / 100,
    problems,
    valid: rest > 0 && problems.every((problem) => problem === null),
  };
}

// ---------------------------------------------------------------------------
// Of a booking

/** What is left of each instalment, oldest first. */
export const openPayments = (instalments: readonly Instalment[]): PlannedPayment[] =>
  tidy(instalments.map(({ dueOn, amount, paid }) => ({ dueOn, amount: (centimes(amount) - centimes(paid)) / 100 })));

/** What to ask for first: all that is late, or the next payment. Null when nothing has a date. */
export function askedNow({ late, next }: DueSummary): (PlannedPayment & { late: boolean }) | null {
  if (late) return { amount: late.amount, dueOn: late.since, late: true };
  return next && { ...next, late: false };
}
