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

type Address = { address: string | null; commune: string | null; wilaya: string | null };

/** "12 rue Didouche - Bab Ezzouar - Alger": whichever parts are known, each written once. */
export const fullAddress = ({ address, commune, wilaya }: Address) =>
  [commune, wilaya].reduce<string>((text, part) => (!part || text.includes(part) ? text : [text, part].filter(Boolean).join(" - ")), address ?? "");
