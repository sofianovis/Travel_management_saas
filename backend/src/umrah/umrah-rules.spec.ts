import { money } from '../common/money.js';
import { bookingTotals, feesAfterRefund, packagePrice, refundableAfterWithdrawal, settleWithdrawal } from './umrah-rules.js';

const balance = (prices: number[], paidAmount: number, cancellationFees = 0) => ({
  pilgrims: prices.map((price) => ({ price })),
  paidAmount,
  cancellationFees,
});
const plain = (value: Record<string, unknown>) => JSON.parse(JSON.stringify(value));

describe('bookingTotals', () => {
  it.each([
    ['nothing paid', balance([100, 200], 0), '300', '300', 'unpaid'],
    ['instalment', balance([100, 200], 50), '300', '250', 'partial'],
    ['settled', balance([100, 200], 300), '300', '0', 'paid'],
    ['kept fee counts as part of the total', balance([100], 140, 40), '140', '0', 'paid'],
    ['everyone withdrew, nothing kept', balance([], 0), '0', '0', 'paid'],
    ['centimes stay exact', balance([0.1, 0.2], 0.3), '0.3', '0', 'paid'],
  ])('%s', (_name, input, total, remaining, paymentStatus) => {
    expect(plain(bookingTotals(input))).toEqual({ total, remaining, paymentStatus });
  });
});

describe('withdrawing a pilgrim', () => {
  it('owes nothing back while those who stay still cost more than was paid', () => {
    const staying = balance([100, 100], 150);
    expect(refundableAfterWithdrawal(staying).toNumber()).toBe(0);
    expect(plain(settleWithdrawal(staying, 0))).toEqual({ cancellationFees: '0', paidAmount: '150' });
  });

  it('can refund what was paid beyond the price of those who stay', () => {
    expect(refundableAfterWithdrawal(balance([100, 100], 300)).toNumber()).toBe(100);
    expect(refundableAfterWithdrawal(balance([], 80)).toNumber()).toBe(80);
  });

  it('keeps what is not refunded as a fee, leaving nothing owed', () => {
    const staying = balance([100, 100], 300);
    const settled = settleWithdrawal(staying, 60);
    expect(plain(settled)).toEqual({ cancellationFees: '40', paidAmount: '240' });
    expect(bookingTotals({ ...staying, ...settled }).remaining.toNumber()).toBe(0);
  });

  it('adds to a fee kept earlier', () => {
    expect(plain(settleWithdrawal(balance([100], 240, 40), 70))).toEqual({ cancellationFees: '70', paidAmount: '170' });
  });
});

describe('feesAfterRefund', () => {
  it('gives kept fees back first, never below zero', () => {
    expect(feesAfterRefund(40, 30).toNumber()).toBe(10);
    expect(feesAfterRefund(40, 100).toNumber()).toBe(0);
  });
});

describe('packagePrice', () => {
  const pkg = { priceQuad: money(1), priceTriple: money(2), priceDouble: null };
  it('reads the price of the room type, or null', () => {
    expect(packagePrice(pkg, 'triple')?.toNumber()).toBe(2);
    expect(packagePrice(pkg, 'double')).toBeNull();
    expect(packagePrice({ ...pkg, priceQuad: money(0) }, 'quad')).toBeNull();
  });
});
