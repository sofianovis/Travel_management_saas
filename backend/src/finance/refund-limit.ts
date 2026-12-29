import { ForbiddenException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { assertRight, type Right } from '../common/auth/rights.js';
import { businessDate, businessDayStart } from '../common/dates.js';
import { money, ZERO, type MoneyInput } from '../common/money.js';
import { say } from '../common/i18n/language.js';
import { REFUND_CATEGORY } from './finance-rules.js';

/** Who gives the money back. */
export interface Refunder {
  userId: string;
  rights: readonly Right[];
  /** Most they may give back in one business day; null: no limit (always null for admins). */
  refundLimit: Prisma.Decimal | null;
}

/**
 * Money given back to a customer (phase 1, piece 3): only with the
 * 'money.refund' right, and within the person's limit **per day**, so one
 * large refund cannot be split into small ones. Every refund line they wrote
 * since midnight (Algiers) counts, whatever its date or source: bookings,
 * Umrah and manual "refunds" entries alike. Voided lines do not.
 *
 * Call inside the transaction that writes the refund: it locks the person's
 * row, so two refunds at once cannot both fit under the limit. NO KEY: an
 * entry they are saving elsewhere points to that row, and must not wait for it.
 */
export async function assertCanRefund(tx: Prisma.TransactionClient, who: Refunder, amount: MoneyInput) {
  assertRight(who, 'money.refund');
  const limit = who.refundLimit;
  if (limit === null) return;

  await tx.$queryRaw`SELECT 1 FROM "User" WHERE "id" = ${who.userId} FOR NO KEY UPDATE`;
  const { _sum } = await tx.financeTransaction.aggregate({
    where: {
      createdById: who.userId,
      type: 'expense',
      category: REFUND_CATEGORY,
      status: { not: 'voided' },
      createdAt: { gte: businessDayStart(businessDate()) },
    },
    _sum: { amount: true },
  });
  const done = _sum.amount ?? ZERO;
  if (done.plus(money(amount)).lte(limit)) return;

  const left = limit.minus(done).lt(0) ? ZERO : limit.minus(done);
  throw new ForbiddenException(
    say(
      `هذا المبلغ يتجاوز حدك اليومي لإرجاع المال: ${limit} د.ج، أرجعت اليوم ${done} د.ج، والمتبقي ${left} د.ج. يمكن لمدير القيام به من حسابه.`,
      `Ce remboursement dépasse votre limite journalière : ${limit} DA, dont ${done} DA déjà remboursés aujourd’hui ; reste ${left} DA. Un responsable peut le faire depuis son compte.`,
    ),
  );
}
