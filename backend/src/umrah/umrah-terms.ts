import { Prisma } from '@prisma/client';
import { addDays, dateOnly } from '../common/dates.js';
import { say } from '../common/i18n/language.js';
import { Money, MoneyInput, ZERO, money } from '../common/money.js';

/**
 * Payment terms and cancellation steps of an Umrah programme (phase 2, piece
 * 2, step C). Pure functions, tested on their own (umrah-terms.spec.ts).
 *
 * Terms are stored as one JSON value: they are always read and written whole,
 * and a booking keeps a copy of those the customer agreed to.
 */

/** A part of a price: a percentage, or an amount per person. */
export const SHARE_UNITS = ['percent', 'amount'] as const;

/** What a cancellation percentage is taken from: the agency's choice. */
export const CANCELLATION_BASES = ['price', 'paid'] as const;

/**
 * Who still owes the part of a cancellation fee that payments do not cover:
 * the booking while someone still travels on it, always, or nobody. The
 * agency's choice.
 */
export const CANCELLATION_CLAIMS = ['staying', 'always', 'never'] as const;

/** Days before the departure, in a cancellation step and for the balance (0: on the day itself). */
export const STEP_DAYS = { min: 1, max: 365 } as const;
export const BALANCE_DAYS = { min: 0, max: 365 } as const;
export const MAX_STEPS = 10;

export interface Share {
  unit: (typeof SHARE_UNITS)[number];
  value: number;
}

/** What the agency keeps from someone who withdraws with fewer than `days` days left; null: from the booking on. */
export interface CancellationStep extends Share {
  days: number | null;
}

/** What a programme says. */
export interface OfferTerms {
  /** Per person, asked for when booking. */
  deposit: Share | null;
  /** The balance is due this many days before the departure. */
  balanceDays: number | null;
  /** In how many payments the rest is paid after the deposit, the last one on the balance date (umrah-instalments.ts). Null: in one. */
  payments: number | null;
  /** From the earliest to the latest. */
  steps: CancellationStep[];
}

/** What the agency's owner decided once for every programme. */
export interface CancellationRules {
  base: (typeof CANCELLATION_BASES)[number];
  claim: (typeof CANCELLATION_CLAIMS)[number];
}

/** What a customer agrees to. */
export type BookingTerms = OfferTerms & CancellationRules;

// ---------------------------------------------------------------------------
// Reading and writing

/** The terms to store: steps from the earliest to the latest, and null when there is nothing in them. */
export function normalizeTerms(terms: Partial<OfferTerms> | null): OfferTerms | null {
  const steps = [...(terms?.steps ?? [])]
    .map(({ days, unit, value }) => ({ days: days ?? null, unit, value }))
    .sort((a, b) => (b.days ?? Infinity) - (a.days ?? Infinity));
  const deposit = terms?.deposit ? { unit: terms.deposit.unit, value: terms.deposit.value } : null;
  const balanceDays = terms?.balanceDays ?? null;
  // Payments are dated from the balance date: without it there is nothing to count.
  const payments = balanceDays === null ? null : (terms?.payments ?? null);
  return deposit || balanceDays !== null || steps.length > 0 ? { deposit, balanceDays, payments, steps } : null;
}

/**
 * Terms as stored; only what `normalizeTerms` and `bookingTerms` return is
 * written, so their shape is known. Those written before 2027-01-08 have no
 * `payments`.
 */
export const readTerms = <T extends OfferTerms = OfferTerms>(stored: Prisma.JsonValue): T | null =>
  stored ? { ...(stored as unknown as T), payments: (stored as Partial<OfferTerms>).payments ?? null } : null;

/** Terms as Prisma writes them: a JSON column is emptied with DbNull, not null. */
export const termsColumn = (terms: OfferTerms | null) => (terms ? (terms as unknown as Prisma.InputJsonObject) : Prisma.DbNull);

/**
 * The terms of a booking: those it was made with, or the programme's of today
 * when it had none yet. Null when neither has any.
 */
export function bookingTerms(agreed: Prisma.JsonValue, programme: Prisma.JsonValue, rules: CancellationRules): BookingTerms | null {
  if (agreed) return readTerms<BookingTerms>(agreed);
  const terms = readTerms(programme);
  return terms && { ...terms, base: rules.base, claim: rules.claim };
}

// ---------------------------------------------------------------------------
// Payment

const least = (a: Money, b: Money) => (a.lt(b) ? a : b);
const most = (a: Money, b: Money) => (a.gt(b) ? a : b);
/** To the centime, half up. */
const percentOf = (value: MoneyInput, amount: Money) => amount.mul(value).div(100).toDecimalPlaces(2);

/** The deposit of a booking: per person, and never more than their price. Zero without one. */
export function depositFor(terms: OfferTerms | null, prices: readonly MoneyInput[]): Money {
  const deposit = terms?.deposit;
  if (!deposit) return ZERO;
  return prices.reduce<Money>((sum, value) => {
    const price = money(value);
    return sum.plus(deposit.unit === 'percent' ? percentOf(deposit.value, price) : least(money(deposit.value), price));
  }, ZERO);
}

const dayOf = (date: Date) => date.toISOString().slice(0, 10);

/**
 * The last day to pay the balance ("YYYY-MM-DD"); null without a rule or a
 * departure date. Someone who books after that day owes it the day they book.
 */
export function balanceDue(terms: OfferTerms | null, departure: Date | null, bookedOn: string): string | null {
  if (!terms || terms.balanceDays === null || !departure) return null;
  const due = addDays(dayOf(departure), -terms.balanceDays);
  // "YYYY-MM-DD" compares as text.
  return due < bookedOn ? bookedOn : due;
}

// ---------------------------------------------------------------------------
// Cancellation

/** Days left before the departure on a day ("YYYY-MM-DD"); 0 or less once it came, null without a date. */
export const daysLeft = (departure: Date | null, day: string): number | null =>
  departure && Math.round((departure.getTime() - dateOnly(day).getTime()) / 86_400_000);

/** The step that applies with this many days left: the latest one reached. Null before the first one. */
export function stepAt(steps: readonly CancellationStep[], left: number): CancellationStep | null {
  const reached = steps.filter(({ days }) => days === null || left < days);
  return reached.reduce<CancellationStep | null>((last, step) => (last === null || (step.days ?? Infinity) < (last.days ?? Infinity) ? step : last), null);
}

interface Paid {
  pilgrims: ReadonlyArray<{ id: string; price: MoneyInput }>;
  paidAmount: MoneyInput;
  cancellationFees: MoneyInput;
}

/**
 * What the terms keep from each pilgrim who would withdraw with `left` days
 * before the departure. Null when they say nothing: no steps, or no departure
 * date. An amount never exceeds the person's price. When the percentage is
 * taken from what was paid, a group's money is shared out by price.
 */
export function withdrawalTerms(booking: Paid, terms: BookingTerms | null, left: number | null) {
  if (!terms || terms.steps.length === 0 || left === null) return null;
  const step = stepAt(terms.steps, left);
  const total = booking.pilgrims.reduce((sum, p) => sum.plus(p.price), ZERO);
  // Fees kept from earlier withdrawals are not money paid for those who are left.
  const paid = most(money(booking.paidAmount).minus(booking.cancellationFees), ZERO);
  const feeOf = (value: MoneyInput): Money => {
    const price = money(value);
    if (!step) return ZERO;
    if (step.unit === 'amount') return least(money(step.value), price);
    if (terms.base === 'price') return percentOf(step.value, price);
    return total.gt(0) ? percentOf(step.value, paid.mul(price).div(total)) : ZERO;
  };
  return { step, fees: Object.fromEntries(booking.pilgrims.map(({ id, price }) => [id, feeOf(price)])) as Record<string, Money> };
}

/** Whether a fee that payments do not cover can be added to what the booking owes. */
export const isClaimable = (claim: CancellationRules['claim'], someoneStays: boolean): boolean =>
  claim === 'always' || (claim === 'staying' && someoneStays);

/**
 * What a withdrawal gives back, or adds to what is owed, when `fee` is kept.
 * `surplus`: what was paid beyond the price of those who stay.
 */
export function settleFee(surplus: Money, fee: Money, claimable: boolean): { refund: Money; added: Money } {
  return { refund: most(surplus.minus(fee), ZERO), added: claimable ? most(fee.minus(surplus), ZERO) : ZERO };
}

// ---------------------------------------------------------------------------
// In words, for the activity log

const describeShare = ({ unit, value }: Share) => (unit === 'percent' ? say(`${value}%`, `${value} %`) : say(`${value} د.ج`, `${value} DA`));

/** The whole terms in one line; null when there are none. */
export function describeTerms(terms: OfferTerms | null): string | null {
  if (!terms) return null;
  const { deposit, balanceDays, payments, steps } = terms;
  return [
    deposit && say(`العربون ${describeShare(deposit)}`, `acompte ${describeShare(deposit)}`),
    balanceDays !== null && say(`الباقي قبل الذهاب بـ ${balanceDays} يوم`, `solde ${balanceDays} j avant le départ`),
    payments !== null && payments > 1 && say(`عدد الدفعات بعد العربون: ${payments}`, `paiements après l’acompte : ${payments}`),
    ...steps.map((step) =>
      step.days === null
        ? say(`الانسحاب: يُحتفظ بـ ${describeShare(step)}`, `désistement : ${describeShare(step)} gardés`)
        : say(`أقل من ${step.days} يوم: يُحتفظ بـ ${describeShare(step)}`, `moins de ${step.days} j : ${describeShare(step)} gardés`),
    ),
  ]
    .filter(Boolean)
    .join(say('، ', ', '));
}
