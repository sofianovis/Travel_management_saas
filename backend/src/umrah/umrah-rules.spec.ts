import { money } from '../common/money.js';
import {
  ageOn,
  bookingTotals,
  isCostMissing,
  keptAfterBounce,
  keptAfterRefund,
  keptAfterVoid,
  kindForAge,
  packagePrice,
  pilgrimCost,
  refundableAfterWithdrawal,
  ROOM_CAPACITY,
  settleWithdrawal,
  takesBed,
  takesSeat,
  type PackageCosts,
} from './umrah-rules.js';
import { PILGRIM_KINDS, ROOM_TYPES } from './dto/umrah.dto.js';

const balance = (prices: number[], paidAmount: number, cancellationFees = 0, refundDue = 0) => ({
  pilgrims: prices.map((price) => ({ price })),
  paidAmount,
  cancellationFees,
  refundDue,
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
    expect(plain(settleWithdrawal(staying, { refund: 0 }))).toEqual({ cancellationFees: '0', refundDue: '0', paidAmount: '150' });
  });

  it('can refund what was paid beyond the price of those who stay', () => {
    expect(refundableAfterWithdrawal(balance([100, 100], 300)).toNumber()).toBe(100);
    expect(refundableAfterWithdrawal(balance([], 80)).toNumber()).toBe(80);
  });

  it('keeps what is not refunded as a fee, leaving nothing owed', () => {
    const staying = balance([100, 100], 300);
    const settled = settleWithdrawal(staying, { refund: 60 });
    expect(plain(settled)).toEqual({ cancellationFees: '40', refundDue: '0', paidAmount: '240' });
    expect(bookingTotals({ ...staying, ...settled }).remaining.toNumber()).toBe(0);
  });

  it('adds to a fee kept earlier', () => {
    expect(plain(settleWithdrawal(balance([100], 240, 40), { refund: 70 }))).toEqual({ cancellationFees: '70', refundDue: '0', paidAmount: '170' });
  });

  it('remembers what is to give back later, inside the money kept', () => {
    const settled = settleWithdrawal(balance([100], 300, 0, 0), { refund: 20, later: 80 });
    expect(plain(settled)).toEqual({ cancellationFees: '180', refundDue: '80', paidAmount: '280' });
    // A second one adds to it.
    expect(plain(settleWithdrawal({ ...balance([], 0), ...settled }, { refund: 0, later: 50 }))).toEqual({ cancellationFees: '280', refundDue: '130', paidAmount: '280' });
  });
});

describe('money kept', () => {
  const kept = { cancellationFees: 200, refundDue: 100 };

  it('goes back first when something is refunded, never below zero', () => {
    expect(plain(keptAfterRefund(kept, 60))).toEqual({ cancellationFees: '140', refundDue: '40' });
    expect(plain(keptAfterRefund(kept, 100))).toEqual({ cancellationFees: '100', refundDue: '0' });
    expect(plain(keptAfterRefund(kept, 500))).toEqual({ cancellationFees: '0', refundDue: '0' });
  });

  it('after a bounced cheque nothing goes back; the fee itself is owed only while someone travels', () => {
    expect(plain(keptAfterBounce(kept, 200, true))).toEqual({ cancellationFees: '100', refundDue: '0' });
    expect(plain(keptAfterBounce(kept, 200, false))).toEqual({ cancellationFees: '0', refundDue: '0' });
    expect(plain(keptAfterBounce({ cancellationFees: 40, refundDue: 0 }, 100, true))).toEqual({ cancellationFees: '40', refundDue: '0' });
  });

  it('a payment recorded by mistake changes nothing to a promise the money left still covers', () => {
    const none = 0; // nobody still travels
    // Really paid 30, a phantom 10 on top; everyone withdrew and 30 was promised.
    const kept = { paidAmount: 40, cancellationFees: 40, refundDue: 30 };
    expect(plain(keptAfterVoid(kept, 10, none))).toEqual({ paidAmount: '30', cancellationFees: '40', refundDue: '30' });
    // The phantom was most of it: only what is left can still be given back.
    expect(plain(keptAfterVoid(kept, 25, none))).toEqual({ paidAmount: '15', cancellationFees: '25', refundDue: '15' });
  });

  it('a promise that came only from the mistake goes with it', () => {
    // Two at 100; 200 recorded, half of it by mistake; one withdrew and 100 was promised.
    const kept = { paidAmount: 200, cancellationFees: 100, refundDue: 100 };
    expect(plain(keptAfterVoid(kept, 100, 100))).toEqual({ paidAmount: '100', cancellationFees: '0', refundDue: '0' });
    // With 30 really kept as a fee, only that fee is still owed.
    expect(plain(keptAfterVoid({ ...kept, refundDue: 70 }, 100, 100))).toEqual({ paidAmount: '100', cancellationFees: '30', refundDue: '0' });
  });

  it('a fee kept stays owed when the payment that covered it is cancelled', () => {
    const kept = { paidAmount: 30, cancellationFees: 30, refundDue: 0 };
    expect(plain(keptAfterVoid(kept, 30, 0))).toEqual({ paidAmount: '0', cancellationFees: '30', refundDue: '0' });
    // A debt older than the mistake is not reduced by it.
    expect(plain(keptAfterVoid({ ...kept, paidAmount: 10 }, 10, 0))).toEqual({ paidAmount: '0', cancellationFees: '30', refundDue: '0' });
  });
});

describe('packagePrice', () => {
  const pkg = {
    priceQuint: null, priceQuad: money(1), priceTriple: money(2), priceDouble: null, priceSingle: money(5),
    priceChildBed: money(0.9), priceChildNoBed: money(0.6), priceInfant: null,
  };
  const priceOf = (kind: string, roomType: string) => packagePrice(pkg, { kind, roomType })?.toNumber() ?? null;

  it('reads the price of an adult’s room type, or null', () => {
    expect(ROOM_TYPES.map((room) => priceOf('adult', room))).toEqual([null, 1, 2, null, 5]);
    expect(packagePrice({ ...pkg, priceQuad: money(0) }, { kind: 'adult', roomType: 'quad' })).toBeNull();
  });

  it('is the same in every room for a child or an infant', () => {
    for (const room of ROOM_TYPES) expect([priceOf('child_bed', room), priceOf('child_no_bed', room), priceOf('infant', room)]).toEqual([0.9, 0.6, null]);
  });
});

describe('seats and beds', () => {
  it('follow the table of the plan', () => {
    expect(PILGRIM_KINDS.map((kind) => [kind, takesSeat(kind), takesBed(kind)])).toEqual([
      ['adult', true, true],
      ['child_bed', true, true],
      ['child_no_bed', true, false],
      ['infant', false, false],
    ]);
    expect(ROOM_TYPES.map((room) => ROOM_CAPACITY[room])).toEqual([5, 4, 3, 2, 1]);
  });
});

describe('ages', () => {
  const day = (text: string) => new Date(`${text}T00:00:00.000Z`);
  it.each([
    ['2025-03-06', '2027-03-05', 1],
    ['2025-03-06', '2027-03-06', 2],
    ['2025-03-06', '2027-04-01', 2],
    ['2024-02-29', '2027-02-28', 2],
    ['2024-02-29', '2027-03-01', 3],
    ['2027-01-01', '2026-12-31', -1],
  ])('born %s, on %s: %i', (birth, on, age) => expect(ageOn(day(birth), day(on))).toBe(age));

  it.each([
    ['child_bed', null, 'child_bed'],
    ['child_bed', 12, 'adult'],
    ['child_bed', 11, 'child_bed'],
    ['infant', 30, 'adult'],
    ['infant', 2, 'child_no_bed'],
    ['infant', 1, 'infant'],
    ['adult', 5, 'adult'],
  ])('%s aged %s is priced as %s', (kind, age, priced) => expect(kindForAge(kind, age, 12)).toBe(priced));
});

describe('what a pilgrim costs', () => {
  const none: PackageCosts = {
    costFlight: null, costFlightInfant: null, costVisa: null,
    costHotelQuint: null, costHotelQuad: null, costHotelTriple: null, costHotelDouble: null, costHotelSingle: null,
  };
  const pkg: PackageCosts = { ...none, costFlight: 90000, costFlightInfant: 9000, costVisa: '30000.50', costHotelQuad: 45000, costHotelDouble: 80000 };
  const cost = (kind: string, roomType = 'quad') => pilgrimCost(pkg, { kind, roomType }).toNumber();

  it('counts the hotel by room type, only for those with a bed', () => {
    expect([cost('adult'), cost('adult', 'double'), cost('child_bed'), cost('child_no_bed')]).toEqual([165000.5, 200000.5, 165000.5, 120000.5]);
  });

  it('gives an infant their own flight cost', () => expect(cost('infant')).toBe(39000.5));

  it('is missing without any cost, or without the hotel of their room when others have one', () => {
    expect(isCostMissing(none, { kind: 'adult', roomType: 'quad' })).toBe(true);
    expect(isCostMissing(none, { kind: 'infant', roomType: 'quad' })).toBe(false);
    expect(isCostMissing(pkg, { kind: 'adult', roomType: 'quad' })).toBe(false);
    expect(isCostMissing(pkg, { kind: 'adult', roomType: 'triple' })).toBe(true);
    expect(isCostMissing(pkg, { kind: 'child_no_bed', roomType: 'triple' })).toBe(false);
    // A visa alone is not a trip: the rest is still to come.
    expect(isCostMissing({ ...none, costVisa: 30000 }, { kind: 'adult', roomType: 'quad' })).toBe(true);
    // No hotel cost at all: the flight and the visa may be all there is.
    expect(isCostMissing({ ...none, costFlight: 90000 }, { kind: 'adult', roomType: 'quad' })).toBe(false);
  });
});
