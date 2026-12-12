import { Prisma } from '@prisma/client';

/**
 * Till (cash drawer) rules shared by every module that records money.
 *
 * A till shift belongs to one user in one branch. While it is open, every
 * finance entry that user records in that branch is linked to it; when it
 * closes, the expected drawer balance is
 *   startingCash + cash income - cash expenses
 * over the linked entries, and those entries become read-only.
 */

/** Payment methods that move physical cash ('كاش' / 'نقداً' are legacy spellings). */
export const CASH_METHODS = ['Cash', 'كاش', 'نقداً'] as const;

export const SHIFT_OPEN = 'OPEN';
export const SHIFT_CLOSED = 'CLOSED';

/** Anything that can query till shifts: the Prisma service or a transaction client. */
type TillShiftReader = Pick<Prisma.TransactionClient, 'tillShift'>;

/**
 * The id of the user's open shift in the given branch, or null when there is
 * none. Entries recorded for another branch are not linked: that cash is not
 * in this user's drawer.
 */
export async function findOpenShiftId(
  db: TillShiftReader,
  userId: string,
  agencyId: string,
  branchId: string | null,
): Promise<string | null> {
  const shift = await db.tillShift.findFirst({
    where: { userId, agencyId, branchId, status: SHIFT_OPEN },
    select: { id: true },
  });
  return shift?.id ?? null;
}
