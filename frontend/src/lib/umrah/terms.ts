import { addDays } from "../format.ts";
import type { CancellationClaim, OfferTerms, UmrahBooking } from "../api/types";

/**
 * Deposit, balance date and withdrawals of an Umrah booking (phase 2, piece
 * 2, step C), shown before anything is sent. The API applies the same rules
 * and has the last word (backend: umrah-terms.ts). Amounts are counted in
 * centimes, so decimals stay exact.
 */

const centimes = (amount: number) => Math.round(amount * 100);

/** The deposit of a booking: per person, and never more than their price. 0 without one. */
export function depositFor(terms: Pick<OfferTerms, "deposit"> | null, prices: readonly number[]): number {
  const deposit = terms?.deposit;
  if (!deposit) return 0;
  const share = (price: number) =>
    deposit.unit === "percent"
      ? Math.round((centimes(price) * centimes(deposit.value)) / 10_000)
      : Math.min(centimes(deposit.value), centimes(price));
  return prices.reduce((sum, price) => sum + share(price), 0) / 100;
}

/** The last day to pay the balance; "" without a rule or a departure date. */
export const balanceDate = (balanceDays: number | null, departure: string | null) =>
  balanceDays !== null && departure ? addDays(departure, -balanceDays) : "";

/** What is still missing from the deposit. Fees kept from earlier withdrawals do not count as paid. */
export const missingDeposit = ({ deposit, paidAmount, cancellationFees }: Pick<UmrahBooking, "deposit" | "paidAmount" | "cancellationFees">) =>
  Math.max(centimes(deposit) - Math.max(centimes(paidAmount) - centimes(cancellationFees), 0), 0) / 100;

/** Whether a fee that payments do not cover can be added to what the booking owes. */
export const isClaimable = (claim: CancellationClaim, someoneStays: boolean) => claim === "always" || (claim === "staying" && someoneStays);

export interface Withdrawal {
  /** The booking today. */
  booking: Pick<UmrahBooking, "total" | "paidAmount" | "pendingAmount">;
  /** The prices of those who leave. */
  leaving: readonly number[];
  claimable: boolean;
}

/** The most that can be kept from those who leave: their price when the rest can be claimed, otherwise what was paid for them. */
export function mostKept({ booking, leaving, claimable }: Withdrawal): number {
  return claimable ? leaving.reduce((sum, price) => sum + centimes(price), 0) / 100 : surplus(booking, leaving) / 100;
}

/** In centimes: what was paid beyond the price of those who stay. */
const surplus = (booking: Withdrawal["booking"], leaving: readonly number[]) =>
  Math.max(centimes(booking.paidAmount) - centimes(booking.total) + leaving.reduce((sum, price) => sum + centimes(price), 0), 0);

/**
 * What a withdrawal changes when the agency keeps `fee`: what it really keeps
 * and gives back, how much of that can go back now (not a cheque the bank has
 * not cleared), and what is added to the bill.
 */
export function settleFee({ booking, leaving, claimable }: Withdrawal, fee: number) {
  const over = surplus(booking, leaving);
  const refund = Math.max(over - centimes(fee), 0);
  const added = claimable ? Math.max(centimes(fee) - over, 0) : 0;
  const cleared = Math.max(centimes(booking.paidAmount) - centimes(booking.pendingAmount), 0);
  return { kept: (over - refund + added) / 100, refund: refund / 100, refundNow: Math.min(refund, cleared) / 100, added: added / 100 };
}
