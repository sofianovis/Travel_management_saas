import { Prisma } from '@prisma/client';
import { EXPENSE, INCOME, LedgerService, REFUND_CATEGORY, paymentDelta } from './ledger.service.js';

const actor = { userId: 'u1', agencyId: 'a1', branchId: 'b1' };

/** Transaction stand-in: the open-shift lookup and the entry insert. */
function fakeTx(openShiftId: string | null = 's1') {
  return {
    tillShift: { findFirst: vi.fn().mockResolvedValue(openShiftId ? { id: openShiftId } : null) },
    financeTransaction: { create: vi.fn((args: { data: object }) => ({ id: 'new', ...args.data })) },
  };
}
const asTx = (tx: ReturnType<typeof fakeTx>) => tx as unknown as Prisma.TransactionClient;
const dataOf = (tx: ReturnType<typeof fakeTx>) => tx.financeTransaction.create.mock.calls[0][0].data as Record<string, unknown>;

describe('paymentDelta', () => {
  it('income for an increase, refund for a decrease, nothing when unchanged', () => {
    expect(paymentDelta(50000, 80000)).toMatchObject({ type: INCOME });
    expect(String(paymentDelta(50000, 80000)!.amount)).toBe('30000');
    expect(paymentDelta('50000.25', '30000')).toMatchObject({ type: EXPENSE });
    expect(String(paymentDelta('50000.25', '30000')!.amount)).toBe('20000.25');
    expect(paymentDelta(new Prisma.Decimal('100.10'), 100.1)).toBeNull();
  });
});

describe('LedgerService', () => {
  const ledger = new LedgerService();
  const change = {
    source: 'booking' as const,
    incomeCategory: 'مبيعات طيران',
    method: 'BaridiMob',
    notes: { payment: 'دفعة', refund: 'استرجاع' },
    ref: 'B-1',
    bookingId: 'B-1',
    customerId: 'c1',
  };

  it('writes an entry dated today in the actor branch and open shift', async () => {
    const tx = fakeTx('s9');
    await ledger.record(asTx(tx), actor, { ...change, type: INCOME, category: 'x', status: 'مؤكد', amount: 10, notes: 'n' });
    const data = dataOf(tx);
    expect(data).toMatchObject({ agencyId: 'a1', branchId: 'b1', shiftId: 's9', source: 'booking', bookingId: 'B-1', method: 'BaridiMob' });
    expect((data.date as Date).toISOString()).toMatch(/T00:00:00\.000Z$/);
    expect(tx.tillShift.findFirst.mock.calls[0][0].where).toMatchObject({ userId: 'u1', agencyId: 'a1', branchId: 'b1', status: 'OPEN' });
  });

  it('writes nothing for a zero amount', async () => {
    const tx = fakeTx();
    expect(await ledger.record(asTx(tx), actor, { ...change, type: INCOME, category: 'x', status: 'مؤكد', amount: 0, notes: 'n' })).toBeNull();
    expect(tx.financeTransaction.create).not.toHaveBeenCalled();
  });

  it('an increase is income in the sale category', async () => {
    const tx = fakeTx();
    await ledger.recordPaymentChange(asTx(tx), actor, { ...change, previous: 50000, current: 80000 });
    expect(dataOf(tx)).toMatchObject({ type: INCOME, category: 'مبيعات طيران', status: 'مؤكد', notes: 'دفعة' });
    expect(String(dataOf(tx).amount)).toBe('30000');
  });

  it('a decrease is a refund (expense), never an edit of the old entry', async () => {
    const tx = fakeTx(null);
    await ledger.recordPaymentChange(asTx(tx), actor, { ...change, previous: 50000, current: 0 });
    expect(dataOf(tx)).toMatchObject({ type: EXPENSE, category: REFUND_CATEGORY, status: 'منجز', notes: 'استرجاع', shiftId: null });
    expect(String(dataOf(tx).amount)).toBe('50000');
  });

  it('no change, no entry', async () => {
    const tx = fakeTx();
    expect(await ledger.recordPaymentChange(asTx(tx), actor, { ...change, previous: 100, current: 100 })).toBeNull();
    expect(tx.financeTransaction.create).not.toHaveBeenCalled();
  });
});
