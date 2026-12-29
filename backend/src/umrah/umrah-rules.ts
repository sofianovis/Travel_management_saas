import { Money, MoneyInput, ZERO, money } from '../common/money.js';
import type { PILGRIM_KINDS, ROOM_TYPES } from './dto/umrah.dto.js';

/**
 * Umrah money and rooming rules that need no database. Pure functions, so
 * they are tested on their own (umrah-rules.spec.ts).
 */

export type RoomType = (typeof ROOM_TYPES)[number];
export type PilgrimKind = (typeof PILGRIM_KINDS)[number];

/** What decides a pilgrim's price, seat, bed and cost. Stored as text, guarded by the DTOs and the database. */
export interface Traveller {
  kind: string;
  roomType: string;
}

/** Beds per room type. */
export const ROOM_CAPACITY: Record<RoomType, number> = { quint: 5, quad: 4, triple: 3, double: 2, single: 1 };

// ---------------------------------------------------------------------------
// Seats and beds (decided 2026-12-22)

/** An infant travels on a parent's knees. */
export const takesSeat = (kind: string): boolean => kind !== 'infant';
/** A child without a bed and an infant sleep in their family's room. */
export const takesBed = (kind: string): boolean => kind === 'adult' || kind === 'child_bed';

// ---------------------------------------------------------------------------
// Ages

/** Under this age on the flight, a baby needs no seat; airlines ask for one from the second birthday. */
export const INFANT_AGE_LIMIT = 2;
/** Under this age, a child; each agency can set its own (AgencySettings.childAgeLimit). */
export const DEFAULT_CHILD_AGE_LIMIT = 12;

/** Full years on a day; both are calendar dates at 00:00 UTC. */
export function ageOn(dateOfBirth: Date, day: Date): number {
  const years = day.getUTCFullYear() - dateOfBirth.getUTCFullYear();
  const birthdayPassed =
    day.getUTCMonth() > dateOfBirth.getUTCMonth() ||
    (day.getUTCMonth() === dateOfBirth.getUTCMonth() && day.getUTCDate() >= dateOfBirth.getUTCDate());
  return birthdayPassed ? years : years - 1;
}

/**
 * The kind whose price applies when someone is registered as younger than
 * they are: an adult sold as a child, or a child sold as an infant, is a
 * discount like any other. With no birth date (`age` null), staff are believed.
 */
export function kindForAge(kind: string, age: number | null, childAgeLimit: number): string {
  if (age === null) return kind;
  if (age >= childAgeLimit) return 'adult';
  return kind === 'infant' && age >= INFANT_AGE_LIMIT ? 'child_no_bed' : kind;
}

// ---------------------------------------------------------------------------
// Prices and costs

const ROOM_PRICE = { quint: 'priceQuint', quad: 'priceQuad', triple: 'priceTriple', double: 'priceDouble', single: 'priceSingle' } as const satisfies Record<RoomType, string>;
const KIND_PRICE = { child_bed: 'priceChildBed', child_no_bed: 'priceChildNoBed', infant: 'priceInfant' } as const satisfies Record<Exclude<PilgrimKind, 'adult'>, string>;
type PriceField = (typeof ROOM_PRICE)[RoomType] | (typeof KIND_PRICE)[keyof typeof KIND_PRICE];

const HOTEL_COST = {
  quint: 'costHotelQuint',
  quad: 'costHotelQuad',
  triple: 'costHotelTriple',
  double: 'costHotelDouble',
  single: 'costHotelSingle',
} as const satisfies Record<RoomType, string>;
type HotelCostField = (typeof HOTEL_COST)[RoomType];

/**
 * The package's price for a traveller: by room type for an adult, the same in
 * every room for the others. Null when the package does not sell it. 0 counts
 * as none: forms save it for an empty price.
 */
export function packagePrice(pkg: Record<PriceField, Money | null>, { kind, roomType }: Traveller): Money | null {
  const field = kind === 'adult' ? ROOM_PRICE[roomType as RoomType] : KIND_PRICE[kind as keyof typeof KIND_PRICE];
  const price = pkg[field];
  return price?.gt(0) ? price : null;
}

/** A package's costs per person, as stored. */
export type PackageCosts = Record<'costFlight' | 'costFlightInfant' | 'costVisa' | HotelCostField, MoneyInput | null>;
/** Reads them with Prisma. */
export const PACKAGE_COSTS = {
  costFlight: true,
  costFlightInfant: true,
  costVisa: true,
  costHotelQuint: true,
  costHotelQuad: true,
  costHotelTriple: true,
  costHotelDouble: true,
  costHotelSingle: true,
} as const satisfies Record<keyof PackageCosts, true>;

/** What a traveller costs the agency: flight, visa and, with a bed, the hotel for their room type. Missing costs count as zero. */
export function pilgrimCost(pkg: PackageCosts, { kind, roomType }: Traveller): Money {
  const hotel = takesBed(kind) ? pkg[HOTEL_COST[roomType as RoomType]] : null;
  return [takesSeat(kind) ? pkg.costFlight : pkg.costFlightInfant, pkg.costVisa, hotel].reduce<Money>((sum, cost) => sum.plus(cost ?? 0), ZERO);
}

/**
 * True when a traveller's cost is known to be incomplete, which makes the
 * profit look higher than it is: neither flight nor hotel (a visa alone is
 * not a trip), or no hotel cost for their
 * room type while the package has one for others. Not asked for an infant,
 * who often costs nothing.
 */
export function isCostMissing(pkg: PackageCosts, traveller: Traveller): boolean {
  const { kind, roomType } = traveller;
  if (!takesSeat(kind)) return false;
  const isSet = (cost: MoneyInput | null) => money(cost ?? 0).gt(0);
  if (!takesBed(kind)) return !isSet(pkg.costFlight);
  if (isSet(pkg[HOTEL_COST[roomType as RoomType]])) return false;
  return !isSet(pkg.costFlight) || Object.values(HOTEL_COST).some((field) => isSet(pkg[field]));
}

// ---------------------------------------------------------------------------
// Balances

interface Balance {
  pilgrims: Array<{ price: MoneyInput }>;
  cancellationFees: MoneyInput;
  paidAmount: MoneyInput;
}

/** Money kept from pilgrims who withdrew, and the part of it that still goes back to the customer. */
export interface KeptMoney {
  cancellationFees: MoneyInput;
  refundDue: MoneyInput;
}

/**
 * What a booking costs and what is still due: its pilgrims' agreed prices,
 * plus anything kept from pilgrims who withdrew.
 */
export function bookingTotals({ pilgrims, cancellationFees, paidAmount }: Balance) {
  const total = pilgrims.reduce((sum, p) => sum.plus(p.price), money(cancellationFees));
  const remaining = total.minus(paidAmount);
  const paymentStatus = remaining.lte(0) ? 'paid' : money(paidAmount).gt(0) ? 'partial' : 'unpaid';
  return { total, remaining, paymentStatus } as const;
}

/**
 * The most that can be refunded when pilgrims withdraw: what was paid beyond
 * the price of those who stay. A family that has paid 150 000 of 300 000
 * still owes money after one of three withdraws, so nothing is due back.
 */
export function refundableAfterWithdrawal(staying: Balance): Money {
  const { remaining } = bookingTotals(staying);
  return remaining.lt(0) ? remaining.negated() : ZERO;
}

/**
 * Fees and amount paid once `refund` was given back; the rest of the surplus
 * is kept as a fee. `added`: the part of the fee that payments do not cover,
 * which the booking still owes (umrah-terms.ts). `later`: the part to give
 * back that could not be given now.
 */
export function settleWithdrawal(
  staying: Balance & KeptMoney,
  { refund, added = 0, later = 0 }: { refund: MoneyInput; added?: MoneyInput; later?: MoneyInput },
) {
  return {
    cancellationFees: money(staying.cancellationFees).plus(refundableAfterWithdrawal(staying)).minus(refund).plus(added),
    refundDue: money(staying.refundDue).plus(later),
    paidAmount: money(staying.paidAmount).minus(refund),
  };
}

/**
 * A refund outside a withdrawal gives back kept fees first: otherwise the
 * returned fee would show as owed again.
 */
export const keptAfterRefund = ({ cancellationFees, refundDue }: KeptMoney, refund: MoneyInput) => ({
  cancellationFees: less(cancellationFees, refund),
  refundDue: less(refundDue, refund),
});

/**
 * A payment that never came (a bounced cheque) has nothing to give back. What
 * was really kept as a fee stays owed while someone still travels; once
 * everyone withdrew, a fee out of money that never came is not a debt.
 */
export function keptAfterBounce(kept: KeptMoney, amount: MoneyInput, someoneStays: boolean) {
  const left = keptAfterRefund(kept, amount);
  if (!someoneStays) return left;
  const notOwed = money(kept.refundDue).minus(left.refundDue);
  return { cancellationFees: money(kept.cancellationFees).minus(notOwed), refundDue: left.refundDue };
}

/**
 * A payment recorded by mistake is taken off what was paid, and is owed again
 * (decided 2026-12-27): a fee kept stays due even when everyone withdrew, so
 * the right payment can be recorded in its place. What was promised to the
 * customer stays only as far as money is left beyond `stayingPrice`, the price
 * of those who still travel; the rest is neither given back nor owed.
 */
export function keptAfterVoid(kept: KeptMoney & { paidAmount: MoneyInput }, amount: MoneyInput, stayingPrice: MoneyInput) {
  const paidAmount = money(kept.paidAmount).minus(amount);
  const refundDue = smaller(kept.refundDue, less(paidAmount, stayingPrice));
  const notOwed = money(kept.refundDue).minus(refundDue);
  return { paidAmount, cancellationFees: money(kept.cancellationFees).minus(notOwed), refundDue };
}

/** The lower of two amounts. */
export const smaller = (a: MoneyInput, b: MoneyInput): Money => (money(a).lt(b) ? money(a) : money(b));

/** `amount` minus `by`, never below zero. */
export function less(amount: MoneyInput, by: MoneyInput): Money {
  const left = money(amount).minus(by);
  return left.lt(0) ? ZERO : left;
}
