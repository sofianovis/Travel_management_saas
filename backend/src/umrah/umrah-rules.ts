import { Money, MoneyInput, ZERO, money } from '../common/money.js';
import type { ROOM_TYPES } from './dto/umrah.dto.js';

/**
 * Umrah money and rooming rules that need no database. Pure functions, so
 * they are tested on their own (umrah-rules.spec.ts).
 */

export type RoomType = (typeof ROOM_TYPES)[number];

/** Beds per room type. */
export const ROOM_CAPACITY: Record<RoomType, number> = { quad: 4, triple: 3, double: 2 };

interface PackagePrices {
  priceQuad: Money | null;
  priceTriple: Money | null;
  priceDouble: Money | null;
}

/**
 * The package's price per person for a room type; null when it sells no such
 * room. 0 counts as none: forms saved it for an empty price.
 */
export function packagePrice(pkg: PackagePrices, roomType: string): Money | null {
  const byRoom: Record<string, Money | null> = { quad: pkg.priceQuad, triple: pkg.priceTriple, double: pkg.priceDouble };
  const price = byRoom[roomType];
  return price?.gt(0) ? price : null;
}

interface Balance {
  pilgrims: Array<{ price: MoneyInput }>;
  cancellationFees: MoneyInput;
  paidAmount: MoneyInput;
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

/** Fees and amount paid once `refund` was given back; the rest of the surplus is kept as a fee. */
export function settleWithdrawal(staying: Balance, refund: MoneyInput) {
  return {
    cancellationFees: money(staying.cancellationFees).plus(refundableAfterWithdrawal(staying)).minus(refund),
    paidAmount: money(staying.paidAmount).minus(refund),
  };
}

/**
 * A refund outside a withdrawal gives back kept fees first: otherwise the
 * returned fee would show as owed again.
 */
export function feesAfterRefund(cancellationFees: MoneyInput, refund: MoneyInput): Money {
  const left = money(cancellationFees).minus(refund);
  return left.lt(0) ? ZERO : left;
}
