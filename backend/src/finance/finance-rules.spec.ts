import { Prisma } from '@prisma/client';
import { balancesOf, categoriesOf, initialStatus, periodStart, totalsOf } from './finance-rules.js';

const row = (type: string, amount: string | null, method = 'Cash') => ({
  type,
  method,
  _sum: { amount: amount === null ? null : new Prisma.Decimal(amount) },
});

describe('initialStatus', () => {
  it('a cheque received waits for the bank, whatever was asked', () => {
    expect(initialStatus('income', 'Cheque')).toBe('pending');
    expect(initialStatus('income', 'Cheque', 'confirmed')).toBe('pending');
  });

  it('everything else counts at once, unless a bank payment is marked as waiting', () => {
    expect(initialStatus('income', 'Cash')).toBe('confirmed');
    expect(initialStatus('income', 'Bank Transfer', 'pending')).toBe('pending');
    expect(initialStatus('expense', 'Cheque')).toBe('confirmed');
  });

  it('cash and expenses cannot wait', () => {
    expect(() => initialStatus('income', 'Cash', 'pending')).toThrow();
    expect(() => initialStatus('expense', 'CIB', 'pending')).toThrow();
  });
});

describe('totals and balances', () => {
  const rows = [row('income', '0.1'), row('income', '0.2', 'Cheque'), row('income', '100', 'CIB'), row('expense', '40', 'Bank Transfer'), row('expense', null)];

  it('adds exactly', () => {
    const { income, expense, net } = totalsOf(rows);
    expect([income, expense, net].map(String)).toEqual(['100.3', '40', '60.3']);
  });

  it('splits by where the money sits', () => {
    const { cash, bank, baridiMob } = balancesOf(rows);
    expect([cash, bank, baridiMob].map(String)).toEqual(['0.1', '60.2', '0']);
  });
});

describe('periodStart', () => {
  it('counts back to the start of the period', () => {
    // 2026-12-16 is a Wednesday.
    expect(periodStart('week', '2026-12-16')).toBe('2026-12-13');
    expect(periodStart('week', '2026-12-13')).toBe('2026-12-13');
    expect(periodStart('month', '2026-12-16')).toBe('2026-12-01');
    expect(periodStart('today', '2026-12-16')).toBe('2026-12-16');
    expect(periodStart('all', '2026-12-16')).toBeUndefined();
  });
});

it('each type has its own categories', () => {
  expect(categoriesOf('income')).toContain('flight_sales');
  expect(categoriesOf('expense')).toContain('refunds');
  expect(categoriesOf('expense')).not.toContain('other_income');
});
