import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { ReadScope, scopeWhere } from '../common/auth/scope.js';
import { ZERO, type Money } from '../common/money.js';
import { addDays, businessDayStart, dateOnly } from '../common/dates.js';
import type { ProfitReportQueryDto } from './dto/finance.dto.js';
import { assertPeriod, COUNTED } from './finance-rules.js';
import {
  linesBy,
  OPERATING_CATEGORIES,
  salesOf,
  SUPPLIER_CATEGORY,
  totalOf,
  UMRAH_SERVICE,
  umrahSold,
  type ProfitGroup,
  type Sold,
} from './profit-rules.js';
import { PACKAGE_COSTS } from '../umrah/umrah-rules.js';

/** How many bookings without a cost the report names; the count covers them all. */
const WITHOUT_COST_LISTED = 50;

/** A booking without a cost, named so it can be completed. */
export interface MissingCost {
  kind: 'booking' | 'umrah';
  id: string;
  reference: string;
  customerName: string;
  service: string;
  packageId: string | null;
  sales: Money;
}

const sum = (rows: ReadonlyArray<{ _sum: { amount: Money | null } }>) => rows.reduce<Money>((total, r) => total.plus(r._sum.amount ?? 0), ZERO);

/**
 * The profit report (phase 1, piece 4). Sales and costs come from the
 * bookings made in the period, confirmed or cancelled; the agency's own
 * expenses come from the journal, by the day they count.
 *
 * Read with readScope, not journalScope: it is gated by 'profit.view', and a
 * branch's profit means nothing without all of its expenses. Umrah bookings
 * are narrowed by the branch that made them.
 *
 * Its money fields are named `sales` and `costs`, never `cost`: whoever may
 * see profits may see what they are made of, so the response serializer must
 * not hide them.
 */
@Injectable()
export class ProfitReportService {
  constructor(private prisma: PrismaService) {}

  async report(scope: ReadScope, { from, to, groupBy = 'service' }: ProfitReportQueryDto) {
    assertPeriod(from, to);
    const made = { gte: businessDayStart(from), lt: businessDayStart(addDays(to, 1)) };
    const bookingsMade = { ...scopeWhere(scope), createdAt: made };

    const [general, missing, pending, umrah, entries] = await Promise.all([
      this.prisma.generalBooking.groupBy({
        by: ['type', 'status', 'branchId', 'createdById'],
        where: { ...bookingsMade, status: { in: ['confirmed', 'cancelled'] } },
        _sum: { amount: true, paidAmount: true, cost: true },
        _count: { _all: true },
      }),
      // A cancelled booking may rightly cost nothing (the supplier kept nothing).
      this.prisma.generalBooking.findMany({
        where: { ...bookingsMade, status: 'confirmed', cost: 0 },
        select: { id: true, reference: true, customerName: true, type: true, amount: true, branchId: true, createdById: true },
      }),
      // Not sold yet: counted once confirmed.
      this.prisma.generalBooking.aggregate({ where: { ...bookingsMade, status: 'pending' }, _sum: { amount: true }, _count: { _all: true } }),
      this.prisma.umrahBooking.findMany({
        where: { agencyId: scope.agencyId, ...(scope.branchId ? { branchId: scope.branchId } : {}), createdAt: made },
        select: {
          id: true,
          reference: true,
          packageId: true,
          branchId: true,
          createdById: true,
          cancellationFees: true,
          refundDue: true,
          customer: { select: { name: true } },
          pilgrims: { select: { price: true, kind: true, roomType: true } },
          package: { select: { name: true, ...PACKAGE_COSTS } },
        },
      }),
      // Entries typed on the finance page: the bookings' own payments and refunds are already in their sales.
      this.prisma.financeTransaction.groupBy({
        by: ['type', 'category'],
        where: {
          ...scopeWhere(scope),
          ...COUNTED,
          countedOn: { gte: dateOnly(from), lte: dateOnly(to) },
          bookingId: null,
          umrahBookingId: null,
        },
        _sum: { amount: true },
        _count: { _all: true },
        orderBy: { _sum: { amount: 'desc' } },
      }),
    ]);

    // Bookings without a cost, per set the database added up.
    const groupOf = (b: { type: string; branchId: string | null; createdById: string | null }) => `${b.type}|${b.branchId}|${b.createdById}`;
    const missingPer = new Map<string, number>();
    for (const b of missing) missingPer.set(groupOf(b), (missingPer.get(groupOf(b)) ?? 0) + 1);
    const umrahSales = umrah.map((booking) => ({ booking, sold: umrahSold(booking, booking.package) }));

    const sold: Sold[] = [
      ...general.map((g) => ({
        service: g.type,
        packageId: null,
        employeeId: g.createdById,
        branchId: g.branchId,
        bookings: g._count._all,
        sales: salesOf(g.status, g._sum.amount ?? 0, g._sum.paidAmount ?? 0),
        costs: g._sum.cost ?? ZERO,
        withoutCost: g.status === 'confirmed' ? (missingPer.get(groupOf(g)) ?? 0) : 0,
      })),
      ...umrahSales.map((u) => u.sold),
    ];

    const withoutCost: MissingCost[] = [
      ...missing.map((b) => ({
        kind: 'booking' as const,
        id: b.id,
        reference: b.reference,
        customerName: b.customerName,
        service: b.type,
        packageId: null,
        sales: b.amount,
      })),
      ...umrahSales
        .filter(({ sold: s }) => s.withoutCost > 0)
        .map(({ booking: b, sold: s }) => ({
          kind: 'umrah' as const,
          id: b.id,
          reference: b.reference,
          customerName: b.customer.name,
          service: UMRAH_SERVICE,
          packageId: b.packageId,
          sales: s.sales,
        })),
    ].sort((x, y) => y.sales.comparedTo(x.sales));

    const lines = linesBy(groupBy, sold);
    const labels = await this.labelsOf(groupBy, lines.map((l) => l.key).filter((key): key is string => key !== null), scope.agencyId, umrah);
    const total = totalOf(sold);

    const income = entries.filter((e) => e.type === 'income');
    const expenses = entries.filter((e) => e.type === 'expense' && (OPERATING_CATEGORIES as readonly string[]).includes(e.category));
    const suppliers = entries.filter((e) => e.type === 'expense' && e.category === SUPPLIER_CATEGORY);
    const byCategory = (rows: typeof entries) => rows.map((e) => ({ category: e.category, amount: e._sum.amount ?? ZERO, count: e._count._all }));
    const otherIncome = sum(income);
    const operating = sum(expenses);

    return {
      from,
      to,
      groupBy,
      lines: lines.map((line) => ({ ...line, label: line.key === null ? null : (labels.get(line.key) ?? null) })),
      total,
      withoutCost: { count: withoutCost.length, bookings: withoutCost.slice(0, WITHOUT_COST_LISTED) },
      pending: { count: pending._count._all, amount: pending._sum.amount ?? ZERO },
      otherIncome: { amount: otherIncome, categories: byCategory(income) },
      expenses: { amount: operating, categories: byCategory(expenses) },
      supplierPayments: { amount: sum(suppliers), count: suppliers.reduce((n, e) => n + e._count._all, 0) },
      result: total.profit.plus(otherIncome).minus(operating),
    };
  }

  /** Names for the lines' keys: programmes, employees or branches. Services are named by the page. */
  private async labelsOf(
    group: ProfitGroup,
    keys: string[],
    agencyId: string,
    umrah: ReadonlyArray<{ packageId: string; package: { name: string } }>,
  ): Promise<Map<string, string>> {
    if (group === 'package') return new Map(umrah.map((b) => [b.packageId, b.package.name]));
    if (group === 'employee') {
      const users = await this.prisma.user.findMany({ where: { id: { in: keys }, agencyId }, select: { id: true, name: true } });
      return new Map(users.map((u) => [u.id, u.name]));
    }
    if (group === 'branch') {
      const branches = await this.prisma.branch.findMany({ where: { id: { in: keys }, agencyId }, select: { id: true, name: true } });
      return new Map(branches.map((b) => [b.id, b.name]));
    }
    return new Map();
  }
}
