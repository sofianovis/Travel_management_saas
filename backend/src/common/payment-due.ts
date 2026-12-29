import { Money, ZERO } from './money.js';

/**
 * Money customers owe, by date (phase 2, piece 6). Umrah bookings have
 * instalments (umrah/umrah-instalments.ts), the others one last day to pay
 * (bookings/booking-rules.ts); both are read the same way from here. Pure
 * functions, tested on their own (payment-due.spec.ts). Days are "YYYY-MM-DD",
 * which compares as text.
 */

/** Activity log: other payment dates or amounts, on any booking. */
export const PAYMENT_DATES_ACTION = 'تعديل آجال الدفع';

/** Money expected on a day, and the part of it that is paid. */
export interface ExpectedPayment {
  dueOn: string;
  amount: Money;
  paid: Money;
}

/** What is left of each payment that is not fully paid, in the same order. */
export const openPayments = (lines: readonly ExpectedPayment[]): Array<Pick<ExpectedPayment, 'dueOn' | 'amount'>> =>
  lines.filter(({ amount, paid }) => amount.gt(paid)).map(({ dueOn, amount, paid }) => ({ dueOn, amount: amount.minus(paid) }));

/**
 * What should have been paid already and since when, and what comes next.
 * `lines` come oldest first. A payment is late from the day after its date.
 */
export function dueOf(lines: readonly ExpectedPayment[], today: string) {
  const open = openPayments(lines);
  const late = open.filter((line) => line.dueOn < today);
  return {
    late: late.length > 0 ? { amount: late.reduce<Money>((sum, line) => sum.plus(line.amount), ZERO), since: late[0].dueOn } : null,
    next: open.find((line) => line.dueOn >= today) ?? null,
  };
}

/** For a list of debts to follow: the oldest date first, those without a date last; on the same day, the largest first. */
export function byUrgency(x: Owed, y: Owed): number {
  const [a, b] = [x.dates[0]?.dueOn, y.dates[0]?.dueOn];
  if (a === b) return y.remaining.comparedTo(x.remaining);
  if (a === undefined || b === undefined) return a === undefined ? 1 : -1;
  return a < b ? -1 : 1;
}

interface Owed {
  /** What is left to pay, oldest first (openPayments). */
  dates: ReadonlyArray<{ dueOn: string }>;
  remaining: Money;
}
