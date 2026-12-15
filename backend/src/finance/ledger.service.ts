import { Injectable } from '@nestjs/common';
import { FinanceTransaction, Prisma } from '@prisma/client';
import { Money, MoneyInput, money } from '../common/money.js';
import { today } from '../common/dates.js';
import { findOpenShiftId } from '../shifts/till.js';

/**
 * The finance ledger (roadmap step 9, audit B3/B4/B9).
 *
 * Every automatic money movement (booking payments, Umrah payments, their
 * corrections and refunds) is written here, inside the caller's transaction,
 * so the record and its money are saved together or not at all.
 *
 * The ledger is append-only for automatic entries (decision 2026-12-13):
 * a change of what a customer has paid adds an adjustment (more income) or a
 * refund (an expense); past entries are never rewritten. Closed till shifts
 * therefore never change, and the history shows every correction. Those
 * entries cannot be edited from the finance page (FinanceService refuses).
 */

/** Where an entry comes from (FinanceTransaction.source, guarded by a DB CHECK). */
export const LEDGER_SOURCES = ['manual', 'booking', 'umrah'] as const;
export type LedgerSource = (typeof LEDGER_SOURCES)[number];
export type AutomaticSource = Exclude<LedgerSource, 'manual'>;

/** The one spelling of each entry type (the old code also wrote 'مدخول', audit B9). */
export const INCOME = 'دخل';
export const EXPENSE = 'مصروف';
export const REFUND_CATEGORY = 'إرجاع أموال';
const CONFIRMED = 'مؤكد';
const DONE = 'منجز';

/** Who moves the money: the entry goes to their branch and their open till shift. */
export interface LedgerActor {
  userId: string;
  agencyId: string;
  branchId: string | null;
}

export interface LedgerEntry {
  source: AutomaticSource;
  type: typeof INCOME | typeof EXPENSE;
  category: string;
  amount: MoneyInput;
  /** Finance payment method ('Cash', 'BaridiMob'…): decides whether the till counts it. */
  method: string;
  status: string;
  notes: string;
  ref?: string | null;
  bookingId?: string | null;
  umrahBookingId?: string | null;
  customerId?: string | null;
}

/** What an entry describing a change of "amount paid" is about. */
export interface PaymentChange {
  source: AutomaticSource;
  previous: MoneyInput;
  current: MoneyInput;
  /** Category of the income line, e.g. 'مبيعات طيران'. Refunds use REFUND_CATEGORY. */
  incomeCategory: string;
  method: string;
  notes: { payment: string; refund: string };
  ref?: string | null;
  bookingId?: string | null;
  umrahBookingId?: string | null;
  customerId?: string | null;
}

/**
 * The entry a change of "amount paid" calls for: income for an increase, a
 * refund for a decrease, nothing when it is unchanged. Pure, for tests.
 */
export function paymentDelta(previous: MoneyInput, current: MoneyInput): { type: typeof INCOME | typeof EXPENSE; amount: Money } | null {
  const delta = money(current).minus(previous);
  if (delta.isZero()) return null;
  return delta.gt(0) ? { type: INCOME, amount: delta } : { type: EXPENSE, amount: delta.negated() };
}

@Injectable()
export class LedgerService {
  /**
   * Writes one automatic entry, dated today, in the actor's branch and open
   * till shift. A zero amount writes nothing (returns null).
   */
  async record(tx: Prisma.TransactionClient, actor: LedgerActor, entry: LedgerEntry): Promise<FinanceTransaction | null> {
    const amount = money(entry.amount);
    if (amount.lte(0)) return null;
    return tx.financeTransaction.create({
      data: {
        ...entry,
        amount,
        date: today(),
        agencyId: actor.agencyId,
        branchId: actor.branchId,
        shiftId: await findOpenShiftId(tx, actor.userId, actor.agencyId, actor.branchId),
      },
    });
  }

  /** Records a change of what the customer has paid (see paymentDelta). */
  async recordPaymentChange(tx: Prisma.TransactionClient, actor: LedgerActor, change: PaymentChange) {
    const delta = paymentDelta(change.previous, change.current);
    if (!delta) return null;
    const income = delta.type === INCOME;
    return this.record(tx, actor, {
      source: change.source,
      type: delta.type,
      category: income ? change.incomeCategory : REFUND_CATEGORY,
      status: income ? CONFIRMED : DONE,
      amount: delta.amount,
      method: change.method,
      notes: income ? change.notes.payment : change.notes.refund,
      ref: change.ref,
      bookingId: change.bookingId,
      umrahBookingId: change.umrahBookingId,
      customerId: change.customerId,
    });
  }
}
