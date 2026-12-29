import { dateOnly } from '../common/dates.js';
import { BOOKING_TYPE_NAMES, expectedPayments, isDiscount, payBeforeProblem, paymentStatusOf, periodRange } from './booking-rules.js';
import { BOOKING_TYPES } from './dto/booking.dto.js';

describe('paymentStatusOf', () => {
  it.each([
    [1000, 0, 'unpaid'],
    [1000, 0.01, 'partial'],
    [1000, 999.99, 'partial'],
    [1000, 1000, 'paid'],
    // No price entered yet: nothing was paid either.
    [0, 0, 'unpaid'],
  ])('price %s, paid %s: %s', (amount, paid, expected) => {
    expect(paymentStatusOf(amount, paid)).toBe(expected);
  });
});

describe('expectedPayments', () => {
  const booking = { status: 'confirmed', amount: 50000, paidAmount: 20000, payBefore: dateOnly('2027-01-10'), date: dateOnly('2027-02-01') };
  const days = (over: object = {}) => expectedPayments({ ...booking, ...over }).map(({ dueOn, amount, paid }) => `${dueOn} ${paid}/${amount}`);

  it('expects the price before the day agreed, or else the travel date', () => {
    expect(days()).toEqual(['2027-01-10 20000/50000']);
    expect(days({ payBefore: null })).toEqual(['2027-02-01 20000/50000']);
  });

  it('expects nothing without a date, or once cancelled', () => {
    expect(days({ payBefore: null, date: null })).toEqual([]);
    expect(days({ status: 'cancelled' })).toEqual([]);
  });
});

describe('payBeforeProblem', () => {
  const TODAY = '2027-01-05';
  const TRIP = '2027-02-01';
  const problem = (payBefore: string | null, date: string | null, before: { payBefore: string | null; date: string | null } | null = null) =>
    payBeforeProblem({ payBefore, date }, before, TODAY);

  it('accepts a day from today up to the trip, or any day to come without a trip date', () => {
    expect([problem(TODAY, TRIP), problem(TRIP, TRIP), problem('2027-09-01', null), problem(null, TRIP)]).toEqual([null, null, null, null]);
  });

  it('refuses a past day, and names one after the trip', () => {
    expect(problem('2027-01-04', TRIP)).toBe('past');
    expect(problem('2027-02-02', TRIP)).toBe('afterTrip');
  });

  it('leaves a day already agreed alone', () => {
    expect(problem('2027-01-02', TRIP, { payBefore: '2027-01-02', date: TRIP })).toBeNull();
    expect(problem('2027-02-20', TRIP, { payBefore: '2027-02-20', date: TRIP })).toBeNull();
    expect(problem('2027-02-20', '2027-02-10', { payBefore: '2027-02-20', date: TRIP })).toBeNull();
  });

  it('notices a trip brought forward before the day agreed', () => {
    expect(problem('2027-01-25', '2027-01-20', { payBefore: '2027-01-25', date: TRIP })).toBe('afterTrip');
    expect(problem('2027-01-25', '2027-01-20', { payBefore: '2027-01-25', date: null })).toBe('afterTrip');
  });
});

describe('periodRange', () => {
  it('one day for "today"', () => {
    expect(periodRange('today', 'travel', '2026-12-15')).toEqual({ from: '2026-12-15', to: '2026-12-15' });
  });

  it('a week looks ahead for travel and back for booking dates', () => {
    expect(periodRange('week', 'travel', '2026-12-28')).toEqual({ from: '2026-12-28', to: '2027-01-03' });
    expect(periodRange('week', 'booked', '2026-03-03')).toEqual({ from: '2026-02-25', to: '2026-03-03' });
  });

  it.each([
    ['2026-12-15', '2026-12-01', '2026-12-31'],
    ['2027-02-28', '2027-02-01', '2027-02-28'],
    ['2028-02-01', '2028-02-01', '2028-02-29'],
    ['2026-04-30', '2026-04-01', '2026-04-30'],
  ])('the calendar month of %s', (today, from, to) => {
    expect(periodRange('month', 'booked', today)).toEqual({ from, to });
  });
});

it('every booking type has an Arabic name for the ledger', () => {
  expect(Object.keys(BOOKING_TYPE_NAMES).sort()).toEqual([...BOOKING_TYPES].sort());
});

describe('isDiscount (the price.discount right)', () => {
  it.each([
    ['a price above its cost', { amount: 1500, cost: 1200 }, undefined, false],
    ['a price at cost', { amount: 1200, cost: 1200 }, undefined, false],
    ['a price below cost', { amount: 1199.99, cost: 1200 }, undefined, true],
    ['a lower price, no money recorded yet', { amount: 1300, cost: 1200 }, { amount: 1500, everPaid: false }, false],
    ['a lower price once money was paid', { amount: 1400, cost: 1200 }, { amount: 1500, everPaid: true }, true],
    ['a higher price once money was paid', { amount: 1600, cost: 1200 }, { amount: 1500, everPaid: true }, false],
  ])('%s', (_label, price, before, expected) => {
    expect(isDiscount(price, before)).toBe(expected);
  });
});
