import { money } from '../common/money.js';
import { assertPeriod } from './finance-rules.js';
import { linesBy, pilgrimCost, salesOf, totalOf, umrahSold, type Sold } from './profit-rules.js';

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
    expect(salesOf('confirmed', 60000, 0).toNumber()).toBe(60000);
  });

  it('a cancelled booking sells only the fee kept', () => {
    expect(salesOf('cancelled', 60000, 5000).toNumber()).toBe(5000);
  });
});

describe('pilgrimCost', () => {
  it('adds up the estimates, missing ones as zero', () => {
    expect(pilgrimCost({ costFlight: 90000, costHotel: '45000.50', costVisa: null }).toNumber()).toBe(135000.5);
    expect(pilgrimCost({ costFlight: null, costHotel: null, costVisa: null }).isZero()).toBe(true);
  });
});

describe('umrahSold', () => {
  const booking = { packageId: 'p1', branchId: 'b1', createdById: 'u1', cancellationFees: 10000, pilgrims: [{ price: 250000 }, { price: 230000 }] };

  it('sells the pilgrims’ prices and the fees kept, against the cost of the pilgrims still on it', () => {
    const s = umrahSold(booking, money(180000));
    expect(s.sales.toNumber()).toBe(490000);
    expect(s.costs.toNumber()).toBe(360000);
    expect(s.withoutCost).toBe(0);
    expect(s.service).toBe('umrah');
  });

  it('is without a cost when the programme has none', () => {
    expect(umrahSold(booking, money(0)).withoutCost).toBe(1);
  });

  it('only fees left, once everyone withdrew: nothing is missing', () => {
    const s = umrahSold({ ...booking, pilgrims: [] }, money(0));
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
