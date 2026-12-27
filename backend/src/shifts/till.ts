import { ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { later, say } from '../common/i18n/language.js';

/**
 * Till (cash drawer) rules shared by every module that records money
 * (docs/MONEY_WINDOWS.md).
 *
 * A till shift belongs to one user in one branch. While it is open, every
 * finance entry that user records in that branch is linked to it; when it
 * closes, the expected drawer balance is
 *   startingCash + cash income - cash expenses
 * over the linked entries that count (not voided ones), and what was expected,
 * counted and missing is written down once and for all.
 */

/** The payment method that moves physical cash. */
export const CASH_METHOD = 'Cash';

export const SHIFT_OPEN = 'OPEN';
export const SHIFT_CLOSED = 'CLOSED';

/** What an agency wants when cash is recorded by someone whose till is not open (AgencySettings.cashWithoutTill). */
export const CASH_RULES = ['warn', 'refuse'] as const;
export type CashRule = (typeof CASH_RULES)[number];

/** An agency that opened no till for this long does not use them: its staff are not warned. */
export const TILL_USED_DAYS = 30;

const NO_TILL = later(
  'وكالتك لا تقبل تسجيل النقد دون وردية مفتوحة في هذا الفرع. افتح ورديتك ثم أعد المحاولة.',
  'Votre agence n’accepte pas d’espèces sans caisse ouverte dans cette succursale. Ouvrez votre caisse, puis réessayez.',
);

/** Who records the money, and where. */
interface TillUser {
  userId: string;
  agencyId: string;
  branchId: string | null;
  /**
   * An agency admin moving money on a booking: they work in any branch, so
   * the money goes where their open till is, whatever the booking's branch.
   */
  anyBranch?: boolean;
}

/**
 * The till an entry belongs to and the branch it is filed in: the user's open
 * shift in the entry's branch, or none. Entries recorded for another branch
 * are not linked: that cash is not in this user's drawer. Cash without a till
 * is refused when the agency chose so (409 `till_needed`).
 *
 * Call it in the transaction that writes the entry. The shift's row is held
 * against ShiftsService.close until then: an entry is either counted by the
 * closing, or not linked to that till at all.
 */
export async function tillFor(tx: Prisma.TransactionClient, { userId, agencyId, branchId, anyBranch = false }: TillUser, method: string) {
  // One at most: a person has a single open shift.
  const [shift] = await tx.$queryRaw<Array<{ id: string; branchId: string | null }>>`
    SELECT "id", "branchId" FROM "TillShift"
    WHERE "userId" = ${userId} AND "agencyId" = ${agencyId} AND "status" = ${SHIFT_OPEN}
      AND (${anyBranch} OR "branchId" IS NOT DISTINCT FROM ${branchId})
    FOR KEY SHARE`;
  if (shift) return { shiftId: shift.id, branchId: shift.branchId ?? branchId };
  if (method === CASH_METHOD) {
    const settings = await tx.agencySettings.findUnique({ where: { agencyId }, select: { cashWithoutTill: true } });
    if (settings?.cashWithoutTill === 'refuse') {
      throw new ConflictException({ statusCode: 409, error: 'Conflict', code: 'till_needed', message: NO_TILL() });
    }
  }
  return { shiftId: null, branchId };
}

/** Whether this shift is still open, holding it open until the transaction ends. */
export async function holdOpen(tx: Prisma.TransactionClient, shiftId: string): Promise<boolean> {
  const rows = await tx.$queryRaw<unknown[]>`SELECT "id" FROM "TillShift" WHERE "id" = ${shiftId} AND "status" = ${SHIFT_OPEN} FOR KEY SHARE`;
  return rows.length > 0;
}

/** The till on screen is no longer the one in the database: an entry arrived since. */
export const tillMoved = (expected: Prisma.Decimal) =>
  new ConflictException({
    statusCode: 409,
    error: 'Conflict',
    code: 'till_moved',
    message: say(
      `تغيّرت حركات الوردية منذ فتح هذه النافذة: المتوقع الآن ${expected} د.ج. راجع المبلغ ثم أعد المحاولة.`,
      `La caisse a changé depuis l’ouverture de cette fenêtre : le montant attendu est maintenant de ${expected} DA. Vérifiez, puis réessayez.`,
    ),
  });
