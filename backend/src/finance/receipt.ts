import type { Prisma } from '@prisma/client';

/** The names a receipt or a line of the journal shows. */
export const ENTRY_NAMES = {
  customer: { select: { id: true, name: true } },
  createdBy: { select: { id: true, name: true } },
  statusChangedBy: { select: { id: true, name: true } },
  /** Where the money was received, and the branch of the booking it pays: they may differ. */
  branch: { select: { id: true, name: true } },
  // Names the payer when a booking was made without a customer file.
  booking: { select: { customerName: true, branch: { select: { id: true, name: true } } } },
  umrahBooking: { select: { packageId: true, branch: { select: { id: true, name: true } } } },
} as const satisfies Prisma.FinanceTransactionInclude;

/**
 * The entry just written, as its receipt is printed: sent back with the
 * payment, so the person who took the money can print it at once, even when
 * the booking is another branch's. Null when no money moved.
 */
export async function receiptOf(tx: Pick<Prisma.TransactionClient, 'financeTransaction'>, entry: { id: string } | null) {
  return entry && tx.financeTransaction.findUniqueOrThrow({ where: { id: entry.id }, include: ENTRY_NAMES });
}
