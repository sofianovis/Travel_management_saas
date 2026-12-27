import { ConflictException, Injectable } from '@nestjs/common';
import { FinanceTransaction, Prisma } from '@prisma/client';
import { Money, MoneyInput, ZERO, money } from '../common/money.js';
import { today } from '../common/dates.js';
import { inBoth, say, type Text } from '../common/i18n/language.js';
import { nextReference } from '../common/references.js';
import { tillFor } from '../shifts/till.js';
import { initialStatus, REFUND_CATEGORY, type LedgerSource, type TransactionCategory, type TransactionType } from './finance-rules.js';
import { assertCanRefund, type Refunder } from './refund-limit.js';
import { assertRight } from '../common/auth/rights.js';

/**
 * The finance ledger (roadmap step 9, audit B3/B4/B9).
 *
 * Every automatic money movement (booking payments, Umrah payments, their
 * corrections and refunds) is written here, inside the caller's transaction,
 * so the record and its money are saved together or not at all.
 *
 * The ledger is append-only for automatic entries (decision 2026-12-13):
 * a change of what a customer has paid adds an adjustment (more income) or a
 * refund (an expense); past entries are never rewritten, and the history shows
 * every correction. A payment recorded by mistake is cancelled with a reason
 * (FinanceService.void): its line stays, crossed out, and a till closed since
 * keeps what was signed. Those entries cannot be edited from the finance page.
 * The database refuses deleting or rewriting any entry, manual ones included
 * (prisma/MIGRATIONS.md).
 *
 * A cheque received counts as paid on its booking at once, but its entry stays
 * 'pending' until staff say it cleared or bounced (FinanceService.settle).
 */

export type AutomaticSource = Exclude<LedgerSource, 'manual'>;

/**
 * Who moves the money: the entry goes to their branch and their open till
 * shift. Their rights decide whether they may give money back (Refunder).
 */
export interface LedgerActor extends Refunder {
  agencyId: string;
  branchId: string | null;
  /** An agency admin: money on a booking goes where their open till is (tillFor). */
  anyBranch?: boolean;
}

/**
 * Cash a till that is closed now has already counted: it replaces a payment
 * recorded wrongly there. It goes in no till, or it would be counted twice.
 */
interface CountedBefore {
  alreadyCounted?: boolean;
}

export interface LedgerEntry extends CountedBefore {
  source: AutomaticSource;
  type: TransactionType;
  category: TransactionCategory;
  amount: MoneyInput;
  /** Finance payment method ('Cash', 'BaridiMob'…): decides whether the till counts it. */
  method: string;
  notes: string;
  /** The same in French: colleagues and printed vouchers may use either language. */
  notesFr?: string;
  ref?: string | null;
  bookingId?: string | null;
  umrahBookingId?: string | null;
  customerId?: string | null;
}

/** What an entry describing a change of "amount paid" is about. */
export interface PaymentChange extends CountedBefore {
  source: AutomaticSource;
  previous: MoneyInput;
  current: MoneyInput;
  /** Category of the income line, e.g. 'flight_sales'. Refunds use REFUND_CATEGORY. */
  incomeCategory: TransactionCategory;
  method: string;
  notes: { payment: Text; refund: Text };
  /** Typed by staff (a cheque number...), added to the entry's notes. */
  note?: string | null;
  ref?: string | null;
  bookingId?: string | null;
  umrahBookingId?: string | null;
  customerId?: string | null;
}

/**
 * The entry a change of "amount paid" calls for: income for an increase, a
 * refund for a decrease, nothing when it is unchanged. Pure, for tests.
 */
export function paymentDelta(previous: MoneyInput, current: MoneyInput): { type: TransactionType; amount: Money } | null {
  const delta = money(current).minus(previous);
  if (delta.isZero()) return null;
  return delta.gt(0) ? { type: 'income', amount: delta } : { type: 'expense', amount: delta.negated() };
}

@Injectable()
export class LedgerService {
  /**
   * Writes one automatic entry, dated today, in the actor's branch and open
   * till shift. A zero amount writes nothing (returns null). Every refund of
   * a booking or an Umrah booking passes here, so this is where the right to
   * give money back and the daily limit are checked (refund-limit.ts). Cash
   * without an open till may be refused (tillFor).
   */
  async record(
    tx: Prisma.TransactionClient,
    actor: LedgerActor,
    { alreadyCounted, ...entry }: LedgerEntry,
  ): Promise<FinanceTransaction | null> {
    const amount = money(entry.amount);
    if (amount.lte(0)) return null;
    if (entry.type === 'expense' && entry.category === REFUND_CATEGORY) await assertCanRefund(tx, actor, amount);
    if (alreadyCounted) assertRight(actor, 'payment.cancel');
    const status = initialStatus(entry.type, entry.method);
    const date = today();
    const place = alreadyCounted ? { shiftId: null, branchId: actor.branchId } : await tillFor(tx, actor, entry.method);
    return tx.financeTransaction.create({
      data: {
        ...entry,
        reference: await nextReference(tx, 'F', actor.agencyId),
        amount,
        status,
        date,
        countedOn: status === 'confirmed' ? date : null,
        agencyId: actor.agencyId,
        createdById: actor.userId,
        ...place,
      },
    });
  }

  /** Records a change of what the customer has paid (see paymentDelta). */
  async recordPaymentChange(tx: Prisma.TransactionClient, actor: LedgerActor, change: PaymentChange) {
    const delta = paymentDelta(change.previous, change.current);
    if (!delta) return null;
    const income = delta.type === 'income';
    const text = income ? change.notes.payment : change.notes.refund;
    const notes = inBoth(() => [
      text(),
      change.alreadyCounted && say('نقد أُحصي من قبل في وردية مغلقة', 'espèces déjà comptées dans une caisse fermée'),
      change.note,
    ].filter(Boolean).join(' - '));
    return this.record(tx, actor, {
      alreadyCounted: change.alreadyCounted,
      source: change.source,
      type: delta.type,
      category: income ? change.incomeCategory : REFUND_CATEGORY,
      amount: delta.amount,
      method: change.method,
      notes: notes.ar,
      notesFr: notes.fr,
      ref: change.ref,
      bookingId: change.bookingId,
      umrahBookingId: change.umrahBookingId,
      customerId: change.customerId,
    });
  }

  /**
   * Refuses giving back more than what was really received. Cheques and
   * transfers the bank has not cleared count as paid, but that money may
   * never arrive.
   */
  async assertRefundable(
    tx: Prisma.TransactionClient,
    booking: { bookingId: string } | { umrahBookingId: string },
    paidAmount: MoneyInput,
    refund: MoneyInput,
  ) {
    const { _sum } = await tx.financeTransaction.aggregate({ where: { ...booking, status: 'pending' }, _sum: { amount: true } });
    const pending = _sum.amount ?? ZERO;
    if (pending.lte(0)) return;
    const received = money(paidAmount).minus(pending);
    if (received.lt(refund)) {
      throw new ConflictException(
        say(
          `على هذا الحجز مبلغ لم يُحصّل بعد (${pending} د.ج)، وأقصى ما يمكن استرجاعه الآن هو ${received} د.ج. سجّل نتيجة الشيك في المالية أولاً`,
          `Un montant de cette réservation n’est pas encore encaissé (${pending} DA) ; le remboursement possible est de ${received} DA au maximum. Enregistrez d’abord le résultat du chèque dans les finances`,
        ),
      );
    }
  }
}
