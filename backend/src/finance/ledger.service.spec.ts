import { Prisma } from '@prisma/client';
import { LedgerService, paymentDelta } from './ledger.service.js';
import { REFUND_CATEGORY } from './finance-rules.js';
import { say } from '../common/i18n/language.js';

const actor = { userId: 'u1', agencyId: 'a1', branchId: 'b1', rights: ['money.refund' as const], refundLimit: null };

/** Transaction stand-in: the open-shift lookup, what the agency wants without one, and the entry insert. */
function fakeTx(openShiftId: string | null = 's1', { branchId = 'b1', cashWithoutTill = 'warn' } = {}) {
  return {
    agencySettings: { findUnique: vi.fn().mockResolvedValue({ cashWithoutTill }) },
    // The open till (tillFor), or the voucher counter (nextReference).
    $queryRaw: vi.fn((sql: TemplateStringsArray, ..._values: unknown[]) =>
      Promise.resolve(sql.join('').includes('TillShift') ? (openShiftId ? [{ id: openShiftId, branchId }] : []) : [{ lastNumber: 7 }]),
    ),
    financeTransaction: { create: vi.fn((args: { data: object }) => ({ id: 'new', ...args.data })) },
  };
}
const asTx = (tx: ReturnType<typeof fakeTx>) => tx as unknown as Prisma.TransactionClient;
const dataOf = (tx: ReturnType<typeof fakeTx>) => tx.financeTransaction.create.mock.calls[0][0].data as Record<string, unknown>;

describe('paymentDelta', () => {
  it('income for an increase, refund for a decrease, nothing when unchanged', () => {
    expect(paymentDelta(50000, 80000)).toMatchObject({ type: 'income' });
    expect(String(paymentDelta(50000, 80000)!.amount)).toBe('30000');
    expect(paymentDelta('50000.25', '30000')).toMatchObject({ type: 'expense' });
    expect(String(paymentDelta('50000.25', '30000')!.amount)).toBe('20000.25');
    expect(paymentDelta(new Prisma.Decimal('100.10'), 100.1)).toBeNull();
  });
});

describe('LedgerService', () => {
  const ledger = new LedgerService();
  const change = {
    source: 'booking' as const,
    incomeCategory: 'flight_sales' as const,
    method: 'BaridiMob',
    notes: { payment: () => say('دفعة', 'Paiement'), refund: () => say('استرجاع', 'Remboursement') },
    ref: 'B-1',
    bookingId: 'B-1',
    customerId: 'c1',
  };

  it('writes an entry dated today in the actor branch and open shift', async () => {
    const tx = fakeTx('s9');
    await ledger.record(asTx(tx), actor, { ...change, type: 'income', category: 'flight_sales', amount: 10, notes: 'n' });
    const data = dataOf(tx);
    expect(data).toMatchObject({ agencyId: 'a1', branchId: 'b1', shiftId: 's9', source: 'booking', bookingId: 'B-1', method: 'BaridiMob' });
    expect(data).toMatchObject({ createdById: 'u1', status: 'confirmed', countedOn: data.date });
    expect(data.reference).toMatch(/^F-\d{4}-0007$/);
    expect((data.date as Date).toISOString()).toMatch(/T00:00:00\.000Z$/);
    const till = tx.$queryRaw.mock.calls.find(([sql]) => sql.join('').includes('TillShift'))!;
    expect(till.slice(1)).toEqual(['u1', 'a1', 'OPEN', false, 'b1']);
  });

  it("an admin's money goes where their open till is, whatever the booking's branch", async () => {
    const tx = fakeTx('s9', { branchId: 'b2' });
    await ledger.recordPaymentChange(asTx(tx), { ...actor, anyBranch: true }, { ...change, previous: 0, current: 10 });
    expect(dataOf(tx)).toMatchObject({ branchId: 'b2', shiftId: 's9' });
  });

  it('cash without an open till is refused when the agency says so, and only cash', async () => {
    const refusing = () => fakeTx(null, { cashWithoutTill: 'refuse' });
    const pay = (tx: ReturnType<typeof fakeTx>, over: object) => ledger.recordPaymentChange(asTx(tx), actor, { ...change, previous: 0, current: 10, ...over });
    await expect(pay(refusing(), { method: 'Cash' })).rejects.toMatchObject({ response: { code: 'till_needed' } });
    await expect(pay(refusing(), { method: 'CIB' })).resolves.toMatchObject({ shiftId: null });
    await expect(pay(fakeTx(null), { method: 'Cash' })).resolves.toMatchObject({ shiftId: null });
  });

  it('cash a closed till already counted goes in no till, and only a manager says so', async () => {
    const tx = fakeTx('s9', { cashWithoutTill: 'refuse' });
    const again = { ...change, method: 'Cash', previous: 0, current: 10, alreadyCounted: true };
    await expect(ledger.recordPaymentChange(asTx(tx), actor, again)).rejects.toThrow();
    await ledger.recordPaymentChange(asTx(tx), { ...actor, rights: ['payment.cancel'] }, again);
    expect(dataOf(tx)).toMatchObject({ shiftId: null, branchId: 'b1' });
    expect(dataOf(tx).notes).toContain('وردية مغلقة');
  });

  it('writes nothing for a zero amount', async () => {
    const tx = fakeTx();
    expect(await ledger.record(asTx(tx), actor, { ...change, type: 'income', category: 'flight_sales', amount: 0, notes: 'n' })).toBeNull();
    expect(tx.financeTransaction.create).not.toHaveBeenCalled();
  });

  it('an increase is income in the sale category', async () => {
    const tx = fakeTx();
    await ledger.recordPaymentChange(asTx(tx), actor, { ...change, previous: 50000, current: 80000 });
    expect(dataOf(tx)).toMatchObject({ type: 'income', category: 'flight_sales', status: 'confirmed', notes: 'دفعة' });
    expect(String(dataOf(tx).amount)).toBe('30000');
  });

  it('a decrease is a refund (expense), never an edit of the old entry', async () => {
    const tx = fakeTx(null);
    await ledger.recordPaymentChange(asTx(tx), actor, { ...change, previous: 50000, current: 0 });
    expect(dataOf(tx)).toMatchObject({ type: 'expense', category: REFUND_CATEGORY, status: 'confirmed', notes: 'استرجاع', shiftId: null });
    expect(String(dataOf(tx).amount)).toBe('50000');
  });

  it('a cheque waits for the bank and does not count yet; the typed note is kept', async () => {
    const tx = fakeTx();
    await ledger.recordPaymentChange(asTx(tx), actor, { ...change, method: 'Cheque', note: 'شيك 12', previous: 0, current: 10 });
    expect(dataOf(tx)).toMatchObject({ status: 'pending', countedOn: null, notes: 'دفعة - شيك 12', notesFr: 'Paiement - شيك 12' });
  });

  it('no change, no entry', async () => {
    const tx = fakeTx();
    expect(await ledger.recordPaymentChange(asTx(tx), actor, { ...change, previous: 100, current: 100 })).toBeNull();
    expect(tx.financeTransaction.create).not.toHaveBeenCalled();
  });
});
