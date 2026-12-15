import { MoneyInput, money } from '../common/money.js';
import { addDays } from '../common/dates.js';
import type { BOOKING_TYPES, DATE_FIELDS, PAYMENT_STATUSES, PERIODS } from './dto/booking.dto.js';

/**
 * Booking rules that need no database. Pure functions, so they are tested on
 * their own (booking-rules.spec.ts).
 */

type ValueOf<T extends readonly unknown[]> = T[number];

/**
 * Arabic names used in what the ledger and the activity log store as text
 * ("مبيعات طيران"). The finance page groups income by these categories, so
 * they must not change with the keys.
 */
export const BOOKING_TYPE_NAMES: Record<ValueOf<typeof BOOKING_TYPES>, string> = {
  flight: 'طيران',
  hotel: 'فندق',
  visa: 'فيزا',
  transport: 'نقل',
};

export const bookingTypeName = (type: string): string => BOOKING_TYPE_NAMES[type as keyof typeof BOOKING_TYPE_NAMES] ?? type;

/**
 * Payment status follows from the two amounts and is never set by hand: a
 * booking cannot say "paid" while the ledger says otherwise.
 */
export function paymentStatusOf(amount: MoneyInput, paidAmount: MoneyInput): ValueOf<typeof PAYMENT_STATUSES> {
  const paid = money(paidAmount);
  if (paid.lte(0)) return 'unpaid';
  return paid.gte(amount) ? 'paid' : 'partial';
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

/** "B-2026-0001". Four digits at least; a busier year simply uses more. */
export const formatReference = (year: number, number: number): string => `B-${year}-${String(number).padStart(4, '0')}`;
