import { addDays, addMonths, dateOnly } from '../common/dates.js';
import { Money, MoneyInput, ZERO, money } from '../common/money.js';

/**
 * The payment dates of an Umrah booking (phase 2, piece 6, decided
 * 2026-12-24). Pure functions, tested on their own (umrah-instalments.spec.ts);
 * the page proposes the same (frontend: lib/umrah/instalments.ts). Days are
 * "YYYY-MM-DD", which compares as text.
 *
 * What is stored is what was agreed; the rest is worked out when read:
 * - the instalments always add up to the booking's total: a change of price, a
 *   withdrawal or a fee changes the last one;
 * - what was paid settles the oldest first, so a payment, a refund or a
 *   bounced cheque never rewrites the dates;
 * - a last instalment agreed for the programme's balance date follows it when
 *   the departure moves.
 */

/** Payments after the deposit that a programme can ask for. */
export const PAYMENT_COUNT = { min: 1, max: 12 } as const;
/** Lines staff can write by hand on one booking. */
export const MAX_INSTALMENTS = 24;
/** A proposed payment comes at least this many days after the booking. */
const FIRST_GAP_DAYS = 7;
/** Proposed amounts are whole thousands of dinars; the last one takes the rest. */
const ROUND_TO = 1000;

export interface Instalment {
  dueOn: string;
  amount: Money;
}

/** An instalment with the part of it that is paid. */
export interface InstalmentState extends Instalment {
  paid: Money;
}

/** As the database keeps it. `withBalance`: due on the programme's balance date, whenever that is. */
export interface StoredInstalment {
  dueOn: Date;
  amount: Money;
  withBalance: boolean;
}

const least = (a: Money, b: Money) => (a.lt(b) ? a : b);
const most = (a: Money, b: Money) => (a.gt(b) ? a : b);
const sumOf = (lines: ReadonlyArray<{ amount: Money }>) => lines.reduce<Money>((sum, line) => sum.plus(line.amount), ZERO);

/** In order, one line a day, without empty ones. */
function tidy(lines: readonly Instalment[]): Instalment[] {
  const byDay = new Map<string, Money>();
  for (const { dueOn, amount } of lines) byDay.set(dueOn, (byDay.get(dueOn) ?? ZERO).plus(amount));
  return [...byDay]
    .filter(([, amount]) => amount.gt(0))
    .map(([dueOn, amount]) => ({ dueOn, amount }))
    .sort((a, b) => (a.dueOn < b.dueOn ? -1 : 1));
}

// ---------------------------------------------------------------------------
// Proposing

/** One payment a month, the last one on `until`. Fewer than asked when there is no time for them all. */
function paymentDays(count: number, from: string, until: string): string[] {
  const earliest = addDays(from, FIRST_GAP_DAYS);
  return Array.from({ length: count }, (_, i) => addMonths(until, i + 1 - count)).filter((day) => day === until || day >= earliest);
}

/** Equal parts in whole thousands. The last ones are smaller, or empty for a small amount. */
function splitAmount(amount: Money, count: number): Money[] {
  const share = amount.div(count).div(ROUND_TO).ceil().mul(ROUND_TO);
  let left = amount;
  return Array.from({ length: count }, (_, i) => {
    const part = i === count - 1 ? left : least(share, left);
    left = left.minus(part);
    return part;
  });
}

/**
 * How to pay what is left: `now` (what is missing from the deposit) on the
 * day itself, then `count` payments until the balance date. Empty when no date
 * is known: nothing is made up.
 */
export function propose({ left, now, count, from, until }: { left: MoneyInput; now: MoneyInput; count: number | null; from: string; until: string | null }): Instalment[] {
  if (until === null) return [];
  const today = least(money(now), money(left));
  const days = paymentDays(count ?? 1, from, until);
  const amounts = splitAmount(money(left).minus(today), days.length);
  return tidy([{ dueOn: from, amount: today }, ...days.map((dueOn, i) => ({ dueOn, amount: amounts[i] }))]);
}

// ---------------------------------------------------------------------------
// Storing

/**
 * The lines to store for a new plan of what is left to pay: what is already
 * paid keeps its place before them. Its dates never come after the new ones,
 * or the money would settle the wrong line.
 */
export function planToStore(current: readonly InstalmentState[], plan: readonly Instalment[], balance: string | null): StoredInstalment[] {
  const next = tidy(plan);
  const first = next[0]?.dueOn;
  const settled = current.map(({ dueOn, paid }) => ({ dueOn: first !== undefined && first < dueOn ? first : dueOn, amount: paid }));
  const lines = tidy([...settled, ...next]);
  return lines.map(({ dueOn, amount }, i) => ({ dueOn: dateOnly(dueOn), amount, withBalance: i === lines.length - 1 && dueOn === balance }));
}

// ---------------------------------------------------------------------------
// Reading

/** The stored lines on their dates of today: a last one that goes with the balance follows it, and no other comes after. */
function onTheirDates(stored: readonly StoredInstalment[], balance: string | null): Instalment[] {
  const follows = balance !== null && stored.some((line) => line.withBalance);
  return stored.map(({ dueOn, amount, withBalance }) => {
    const day = dueOn.toISOString().slice(0, 10);
    return { dueOn: follows && (withBalance || day > balance) ? balance : day, amount };
  });
}

/** Lines that add up to `total`: more is added to the last one, less is taken from the last ones. */
function fitTo(lines: readonly Instalment[], total: Money): Instalment[] {
  const fitted: Instalment[] = [];
  let left = total;
  for (const line of lines) {
    const amount = least(line.amount, left);
    left = left.minus(amount);
    if (amount.gt(0)) fitted.push({ ...line, amount });
  }
  const last = fitted.at(-1);
  if (last && left.gt(0)) last.amount = last.amount.plus(left);
  return fitted;
}

export interface Schedule {
  /** What was agreed; empty for a booking without a plan, which follows its terms. */
  stored: readonly StoredInstalment[];
  total: Money;
  paid: MoneyInput;
  deposit: Money;
  bookedOn: string;
  /** The day the terms ask for the balance; null when they do not say. */
  balance: string | null;
}

/** The instalments of a booking today, oldest first. Empty when nothing gives a date. */
export function scheduleOf({ stored, total, paid, deposit, bookedOn, balance }: Schedule): InstalmentState[] {
  const agreed = stored.length > 0
    ? onTheirDates(stored, balance)
    : propose({ left: total, now: deposit, count: 1, from: bookedOn, until: balance });
  let left = money(paid);
  return fitTo(tidy(agreed), total).map((line) => {
    const settled = most(least(line.amount, left), ZERO);
    left = left.minus(settled);
    return { ...line, paid: settled };
  });
}

/** What should have been paid already and since when, and what comes next. An instalment is late from the day after its date. */
export function dueOf(lines: readonly InstalmentState[], today: string) {
  const open = lines.map(({ dueOn, amount, paid }) => ({ dueOn, amount: amount.minus(paid) })).filter((line) => line.amount.gt(0));
  const late = open.filter((line) => line.dueOn < today);
  return {
    late: late.length > 0 ? { amount: sumOf(late), since: late[0].dueOn } : null,
    next: open.find((line) => line.dueOn >= today) ?? null,
  };
}
