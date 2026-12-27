import { money } from '../common/money.js';
import { assertPeriod } from './finance-rules.js';
import { linesBy, salesOf, totalOf, umrahSold, type Sold } from './profit-rules.js';
import type { PackageCosts } from '../umrah/umrah-rules.js';

const sold = (over: Omit<Partial<Sold>, 'sales' | 'costs'> & { sales: number; costs: number }): Sold => ({
  service: 'flight',
  packageId: null,
  employeeId: 'u1',
  branchId: 'b1',
  bookings: 1,
  withoutCost: 0,
  ...over,
  sales: money(over.sales),
  costs: money(over.costs),
});

describe('salesOf', () => {
  it('a booking sells its price, paid or not', () => {
    expect(salesOf('confirmed', { amount: 60000, paidAmount: 0, refundDue: 0 }).toNumber()).toBe(60000);
  });

  it('a cancelled booking sells only the fee kept', () => {
    expect(salesOf('cancelled', { amount: 60000, paidAmount: 5000, refundDue: 0 }).toNumber()).toBe(5000);
  });

  it('money promised to the customer is not a fee kept', () => {
    expect(salesOf('cancelled', { amount: 60000, paidAmount: 30000, refundDue: 25000 }).toNumber()).toBe(5000);
  });
});

describe('umrahSold', () => {
  const booking = {
    packageId: 'p1', branchId: 'b1', createdById: 'u1', cancellationFees: 10000, refundDue: 0,
    pilgrims: [
      { price: 250000, kind: 'adult', roomType: 'quad' },
      { price: 230000, kind: 'child_no_bed', roomType: 'quad' },
      { price: 30000, kind: 'infant', roomType: 'quad' },
    ],
  };
  const none: PackageCosts = {
    costFlight: null, costFlightInfant: null, costVisa: null,
    costHotelQuint: null, costHotelQuad: null, costHotelTriple: null, costHotelDouble: null, costHotelSingle: null,
  };
  const costs: PackageCosts = { ...none, costFlight: 100000, costFlightInfant: 10000, costVisa: 30000, costHotelQuad: 50000 };

  it('sells the pilgrims’ prices and the fees kept, against what each pilgrim still on it costs', () => {
    const s = umrahSold(booking, costs);
    expect(s.sales.toNumber()).toBe(520000);
    // 180 000 with a bed, 130 000 without, 40 000 for the infant.
    expect(s.costs.toNumber()).toBe(350000);
    expect(s.withoutCost).toBe(0);
    expect(s.service).toBe('umrah');
  });

  it('does not count as sold what still goes back to the customer', () => {
    expect(umrahSold({ ...booking, refundDue: 4000 }, costs).sales.toNumber()).toBe(516000);
  });

  it('is without a cost when the programme has none', () => {
    expect(umrahSold(booking, none).withoutCost).toBe(1);
  });

  it('is without a cost when one pilgrim’s room type has none', () => {
    expect(umrahSold(booking, { ...costs, costHotelQuad: null, costHotelDouble: 80000 }).withoutCost).toBe(1);
  });

  it('only fees left, once everyone withdrew: nothing is missing', () => {
    const s = umrahSold({ ...booking, pilgrims: [] }, none);
    expect(s.sales.toNumber()).toBe(10000);
    expect(s.withoutCost).toBe(0);
  });
});

describe('linesBy', () => {
  const rows = [
    sold({ service: 'flight', sales: 100000, costs: 80000, withoutCost: 1 }),
    sold({ service: 'flight', sales: 50000, costs: 45000, employeeId: null }),
    sold({ service: 'umrah', packageId: 'p1', sales: 500000, costs: 360000, branchId: null }),
  ];

  it('adds up each group, biggest sales first', () => {
    const lines = linesBy('service', rows);
    expect(lines.map((l) => l.key)).toEqual(['umrah', 'flight']);
    expect(lines[1]).toMatchObject({ bookings: 2, withoutCost: 1 });
    expect(lines[1].sales.toNumber()).toBe(150000);
    expect(lines[1].profit.toNumber()).toBe(25000);
  });

  it('puts the line without a key last ("other services", "unknown", "no branch")', () => {
    expect(linesBy('package', rows).map((l) => l.key)).toEqual(['p1', null]);
    expect(linesBy('employee', rows).map((l) => l.key)).toEqual(['u1', null]);
    expect(linesBy('branch', rows).map((l) => l.key)).toEqual(['b1', null]);
  });

  it('every grouping adds up to the same total', () => {
    const total = totalOf(rows);
    expect(total.profit.toNumber()).toBe(165000);
    for (const group of ['service', 'package', 'employee', 'branch'] as const) {
      const lines = linesBy(group, rows);
      expect(lines.reduce((sum, l) => sum.plus(l.profit), money(0)).toNumber()).toBe(165000);
      expect(lines.reduce((n, l) => n + l.bookings, 0)).toBe(total.bookings);
    }
  });

  it('a loss stays a loss', () => {
    expect(totalOf([sold({ sales: 1000, costs: 4000 })]).profit.toNumber()).toBe(-3000);
  });
});

describe('assertPeriod', () => {
  it('refuses a period that ends before it starts', () => {
    expect(() => assertPeriod('2026-12-31', '2026-12-01')).toThrow();
    expect(() => assertPeriod('2026-12-01', '2026-12-01')).not.toThrow();
  });
});
