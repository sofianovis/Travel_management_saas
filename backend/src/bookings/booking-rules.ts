import { MoneyInput, money } from '../common/money.js';
import { addDays, dayOf } from '../common/dates.js';
import type { ExpectedPayment } from '../common/payment-due.js';
import type { BOOKING_TYPES, DATE_FIELDS, PAYMENT_STATUSES, PERIODS } from './dto/booking.dto.js';
import { later, type Text } from '../common/i18n/language.js';

/**
 * Booking rules that need no database. Pure functions, so they are tested on
 * their own (booking-rules.spec.ts).
 */

type ValueOf<T extends readonly unknown[]> = T[number];

/** Names used in the notes of ledger entries. */
export const BOOKING_TYPE_NAMES: Record<ValueOf<typeof BOOKING_TYPES>, Text> = {
  flight: later('طيران', 'Vol'),
  hotel: later('فندق', 'Hôtel'),
  visa: later('تأشيرة', 'Visa'),
  transport: later('نقل', 'Transport'),
};

export const bookingTypeName = (type: string): string => BOOKING_TYPE_NAMES[type as keyof typeof BOOKING_TYPE_NAMES]?.() ?? type;

/** The ledger category of what a booking earns; each booking type has its own (finance-rules.ts). */
export const salesCategory = (type: string) => `${type as (typeof BOOKING_TYPES)[number]}_sales` as const;

/**
 * Payment status follows from the two amounts and is never set by hand: a
 * booking cannot say "paid" while the ledger says otherwise.
 */
export function paymentStatusOf(amount: MoneyInput, paidAmount: MoneyInput): ValueOf<typeof PAYMENT_STATUSES> {
  const paid = money(paidAmount);
  if (paid.lte(0)) return 'unpaid';
  return paid.gte(amount) ? 'paid' : 'partial';
}

/** The days that decide when a booking must be paid, "YYYY-MM-DD". */
export interface PayDates {
  payBefore: string | null;
  /** The travel date. */
  date: string | null;
}

/** The last day to pay: the one agreed, or else the travel date (decided 2026-12-24). Null when neither is known. */
export const lastDayToPay = ({ payBefore, date }: PayDates) => payBefore ?? date;

/** What a booking still expects from the customer. A cancelled one expects nothing: what was kept on it is a fee. */
export function expectedPayments(booking: {
  status: string;
  amount: MoneyInput;
  paidAmount: MoneyInput;
  payBefore: Date | null;
  date: Date | null;
}): ExpectedPayment[] {
  const dueOn = lastDayToPay({ payBefore: dayOf(booking.payBefore), date: dayOf(booking.date) });
  if (booking.status === 'cancelled' || dueOn === null) return [];
  return [{ dueOn, amount: money(booking.amount), paid: money(booking.paidAmount) }];
}

/**
 * What is wrong with a "pay before" date: already `past`, or `afterTrip`,
 * which only a manager may accept. A date that was already so on the stored
 * booking (`before`) can stay when something else changes.
 */
export function payBeforeProblem({ payBefore, date }: PayDates, before: PayDates | null, today: string): 'past' | 'afterTrip' | null {
  if (payBefore === null) return null;
  const kept = before?.payBefore === payBefore;
  if (!kept && payBefore < today) return 'past';
  const isAfter = (trip: string | null) => trip !== null && payBefore > trip;
  return isAfter(date) && !(kept && isAfter(before.date)) ? 'afterTrip' : null;
}

/**
 * First and last day (both included) of a period filter. A week looks ahead
 * for travel dates (who leaves in the next 7 days) and back for booking
 * dates (what was sold in the last 7 days); a month is the calendar month.
 */
export function periodRange(
  period: ValueOf<typeof PERIODS>,
  dateField: ValueOf<typeof DATE_FIELDS>,
  today: string,
): { from: string; to: string } {
  if (period === 'today') return { from: today, to: today };
  if (period === 'week') {
    return dateField === 'travel' ? { from: today, to: addDays(today, 6) } : { from: addDays(today, -6), to: today };
  }
  const from = `${today.slice(0, 7)}-01`;
  // Day 1 plus 31 is always in the next month.
  const nextMonth = `${addDays(from, 31).slice(0, 7)}-01`;
  return { from, to: addDays(nextMonth, -1) };
}

/**
 * Whether a booking's price is a discount that needs the 'price.discount'
 * right (phase 1, piece 3): sold below its cost, or lowered once money was
 * recorded on it, even if that was refunded or cancelled since. `before` is
 * the stored booking when it is edited. Pure, for tests.
 */
export function isDiscount(price: { amount: MoneyInput; cost: MoneyInput }, before?: { amount: MoneyInput; everPaid: boolean }): boolean {
  const amount = money(price.amount);
  if (amount.lt(price.cost)) return true;
  return before !== undefined && before.everPaid && amount.lt(before.amount);
}
