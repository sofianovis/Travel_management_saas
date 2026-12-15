import { BOOKING_TYPE_NAMES, formatReference, paymentStatusOf, periodRange } from './booking-rules.js';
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

describe('formatReference', () => {
  it('pads to four digits and keeps longer numbers whole', () => {
    expect(formatReference(2026, 1)).toBe('B-2026-0001');
    expect(formatReference(2026, 12345)).toBe('B-2026-12345');
  });
});

it('every booking type has an Arabic name for the ledger', () => {
  expect(Object.keys(BOOKING_TYPE_NAMES).sort()).toEqual([...BOOKING_TYPES].sort());
});
