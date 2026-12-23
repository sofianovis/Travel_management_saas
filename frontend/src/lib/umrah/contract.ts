import type { UmrahBooking } from "../api/types";

/** The amounts of a booking as its contract states them (phase 2, piece 2, step D). */

/** Added in centimes, so decimals stay exact. */
const add = (...amounts: number[]) => amounts.reduce((sum, amount) => sum + Math.round(amount * 100), 0) / 100;

type Balance = Pick<UmrahBooking, "total" | "paidAmount" | "remaining" | "cancellationFees" | "refundDue">;

/**
 * `price` is what those still on the booking cost; what was kept from people
 * who withdrew is apart. Money that still goes back to the customer is
 * neither paid for this trip nor a fee.
 */
export const contractAmounts = ({ total, paidAmount, remaining, cancellationFees, refundDue }: Balance) => ({
  price: add(total, -cancellationFees),
  fees: add(cancellationFees, -refundDue),
  paid: add(paidAmount, -refundDue),
  remaining,
});

/** "12 rue Didouche - Alger": an address with its wilaya, or whichever is known. */
export const fullAddress = ({ address, wilaya }: { address: string | null; wilaya: string | null }) =>
  [address, address && wilaya && address.includes(wilaya) ? null : wilaya].filter(Boolean).join(" - ");
