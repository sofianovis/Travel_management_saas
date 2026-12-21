import { money, ZERO, type Money, type MoneyInput } from '../common/money.js';
import type { TransactionCategory } from './finance-rules.js';

/**
 * The profit report (phase 1, piece 4): what the bookings made in a period
 * sold, what they cost, and what is left once the agency's own expenses are
 * paid. Pure rules here, tested on their own (profit-rules.spec.ts); the
 * database work is in profit-report.service.ts.
 */

/** How the report's table is split. */
export const PROFIT_GROUPS = ['service', 'package', 'employee', 'branch'] as const;
export type ProfitGroup = (typeof PROFIT_GROUPS)[number];

/** The service of Umrah bookings, beside the general booking types (flight, hotel...). */
export const UMRAH_SERVICE = 'umrah';

/**
 * Expenses taken from the gross profit. Supplier payments are shown but not
 * taken: the cost is already in the bookings, and taking both would count it
 * twice. Refunds are taken only when they are not tied to a booking, since a
 * booking's own refunds already lower what it sold.
 */
export const OPERATING_CATEGORIES = ['operating_costs', 'salaries', 'marketing', 'other_expense', 'refunds'] as const satisfies readonly TransactionCategory[];
export const SUPPLIER_CATEGORY = 'supplier_payments' satisfies TransactionCategory;

/** One Umrah booking, or a set of alike general bookings the database added up. */
export interface Sold {
  /** Booking type (flight, hotel, visa, transport) or UMRAH_SERVICE. */
  service: string;
  /** The Umrah programme; null for general bookings. */
  packageId: string | null;
  /** Who made the booking; null when unknown (before step 14, or user deleted). */
  employeeId: string | null;
  branchId: string | null;
  bookings: number;
  sales: Money;
  costs: Money;
  /** Bookings with no cost entered: they make the profit look higher than it is. */
  withoutCost: number;
}

/** One line of the table. `key` is null for "other services", "unknown" or "no branch". */
export interface ProfitLine {
  key: string | null;
  bookings: number;
  sales: Money;
  costs: Money;
  profit: Money;
  withoutCost: number;
}

const KEY_OF: Record<ProfitGroup, (sold: Sold) => string | null> = {
  service: (sold) => sold.service,
  package: (sold) => sold.packageId,
  employee: (sold) => sold.employeeId,
  branch: (sold) => sold.branchId,
};

/**
 * What a general booking sold: its price; once cancelled, the fee kept, which
 * is what the customer still has paid after the refund.
 */
export const salesOf = (status: string, amount: MoneyInput, paidAmount: MoneyInput): Money =>
  status === 'cancelled' ? money(paidAmount) : money(amount);

/** What one pilgrim of a programme costs: its estimates added up, zero when none was entered. */
export const pilgrimCost = (pkg: { costFlight: MoneyInput | null; costHotel: MoneyInput | null; costVisa: MoneyInput | null }): Money =>
  [pkg.costFlight, pkg.costHotel, pkg.costVisa].reduce<Money>((sum, cost) => sum.plus(cost ?? 0), ZERO);

/**
 * One Umrah booking: its pilgrims' agreed prices plus the fees kept from
 * those who withdrew, against the programme's cost per pilgrim still on it.
 * What a withdrawn pilgrim cost is not known (a limit of phase 1).
 */
export function umrahSold(
  booking: { packageId: string; branchId: string | null; createdById: string | null; cancellationFees: MoneyInput; pilgrims: ReadonlyArray<{ price: MoneyInput }> },
  perPilgrim: Money,
): Sold {
  const pilgrims = booking.pilgrims.length;
  return {
    service: UMRAH_SERVICE,
    packageId: booking.packageId,
    employeeId: booking.createdById,
    branchId: booking.branchId,
    bookings: 1,
    sales: booking.pilgrims.reduce<Money>((sum, p) => sum.plus(p.price), money(booking.cancellationFees)),
    costs: perPilgrim.times(pilgrims),
    withoutCost: pilgrims > 0 && perPilgrim.isZero() ? 1 : 0,
  };
}

const lineOf = (key: string | null, sold: readonly Sold[]): ProfitLine => {
  const sales = sold.reduce<Money>((sum, s) => sum.plus(s.sales), ZERO);
  const costs = sold.reduce<Money>((sum, s) => sum.plus(s.costs), ZERO);
  return {
    key,
    bookings: sold.reduce((sum, s) => sum + s.bookings, 0),
    sales,
    costs,
    profit: sales.minus(costs),
    withoutCost: sold.reduce((sum, s) => sum + s.withoutCost, 0),
  };
};

/** One line per group, biggest sales first; the line without a key last. */
export function linesBy(group: ProfitGroup, sold: readonly Sold[]): ProfitLine[] {
  const groups = new Map<string | null, Sold[]>();
  for (const s of sold) {
    const key = KEY_OF[group](s);
    groups.set(key, [...(groups.get(key) ?? []), s]);
  }
  return [...groups]
    .map(([key, rows]) => lineOf(key, rows))
    .sort((a, b) => Number(a.key === null) - Number(b.key === null) || b.sales.comparedTo(a.sales));
}

/** The table's total line. */
export const totalOf = (sold: readonly Sold[]): ProfitLine => lineOf(null, sold);
