import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { type ReadScope, scopeWhere } from '../common/auth/scope.js';
import { type Money, ZERO } from '../common/money.js';
import { addDays, businessDate, businessDayStart, dateOnly } from '../common/dates.js';
import { COUNTED, REFUND_CATEGORY } from './finance-rules.js';
import { salesOf, umrahSold } from './profit-rules.js';
import { PACKAGE_COSTS } from '../umrah/umrah-rules.js';

/** A till closed that day with its gap, or one still open when the day ended (or now). */
export interface DayTill {
  id: string;
  openedAt: Date;
  /** Null: not closed that day. */
  closedAt: Date | null;
  /** Counted less expected: below zero, money is missing. Null while open. */
  gap: Money | null;
  gapReason: string | null;
  branch: { id: string; name: string } | null;
}

export interface DayFigures {
  /** Bookings made that day and confirmed, Umrah included. */
  bookings: number;
  /** What they sold; for a cancelled one, the fee kept. As in the profit report. */
  sales: Money;
  /** Made that day, still to be confirmed: not sold yet. */
  toConfirm: number;
  /** Money in that counts on that day, as in every total. */
  collected: Money;
  /** Cheques and transfers dated that day which the bank has not cleared: not in `collected`. */
  waiting: Money;
  givenBack: Money;
}

const nothing = (): DayFigures & { tills: DayTill[] } => ({
  bookings: 0,
  sales: ZERO,
  toConfirm: 0,
  collected: ZERO,
  waiting: ZERO,
  givenBack: ZERO,
  tills: [],
});

/**
 * "The day" (docs/TODAY.md): what each person sold, collected and gave back,
 * and the gap of the tills they closed. The scope is journalScope's: those
 * who may see the whole journal see everyone, the others only themselves
 * (decided 2026-12-28).
 */
@Injectable()
export class DayReportService {
  constructor(private readonly prisma: PrismaService) {}

  async report(scope: ReadScope, date: string = businessDate()) {
    const where = scopeWhere(scope);
    const [start, end] = [businessDayStart(date), businessDayStart(addDays(date, 1))];
    const made = { gte: start, lt: end };

    const [general, umrah, entries, waiting, shifts] = await Promise.all([
      this.prisma.generalBooking.groupBy({
        by: ['createdById', 'status'],
        where: { ...where, createdAt: made },
        _sum: { amount: true, paidAmount: true, refundDue: true },
        _count: { _all: true },
      }),
      this.prisma.umrahBooking.findMany({
        where: { ...where, createdAt: made },
        select: {
          packageId: true,
          branchId: true,
          createdById: true,
          cancellationFees: true,
          refundDue: true,
          pilgrims: { select: { price: true, kind: true, roomType: true } },
          package: { select: PACKAGE_COSTS },
        },
      }),
      this.prisma.financeTransaction.groupBy({
        by: ['createdById', 'type'],
        where: { ...where, ...COUNTED, countedOn: dateOnly(date), OR: [{ type: 'income' }, { category: REFUND_CATEGORY }] },
        _sum: { amount: true },
      }),
      this.prisma.financeTransaction.groupBy({
        by: ['createdById'],
        where: { ...where, type: 'income', status: 'pending', date: dateOnly(date) },
        _sum: { amount: true },
      }),
      this.prisma.tillShift.findMany({
        where: {
          agencyId: scope.agencyId,
          // One's own tills whatever their branch, as in the shift history: people move while a till is open.
          branchId: scope.createdById ? undefined : scope.branchId,
          userId: scope.createdById,
          openedAt: { lt: end },
          OR: [{ closedAt: null }, { closedAt: { gte: start } }],
        },
        select: { id: true, userId: true, openedAt: true, closedAt: true, discrepancy: true, gapReason: true, branch: { select: { id: true, name: true } } },
        orderBy: [{ openedAt: 'asc' }, { id: 'asc' }],
      }),
    ]);

    const people = new Map<string | null, ReturnType<typeof nothing>>();
    const of = (id: string | null) => {
      const line = people.get(id) ?? nothing();
      people.set(id, line);
      return line;
    };
    // Someone who sees only their own day always has a line, even before their first booking.
    if (scope.createdById) of(scope.createdById);

    for (const { createdById, status, _sum, _count } of general) {
      const line = of(createdById);
      if (status === 'pending') line.toConfirm += _count._all;
      else line.sales = line.sales.plus(salesOf(status, _sum));
      if (status === 'confirmed') line.bookings += _count._all;
    }
    for (const booking of umrah) {
      const line = of(booking.createdById);
      line.sales = line.sales.plus(umrahSold(booking, booking.package).sales);
      if (booking.pilgrims.length > 0) line.bookings++;
    }
    for (const { createdById, type, _sum } of entries) {
      const line = of(createdById);
      if (type === 'income') line.collected = _sum.amount ?? ZERO;
      else line.givenBack = _sum.amount ?? ZERO;
    }
    for (const { createdById, _sum } of waiting) of(createdById).waiting = _sum.amount ?? ZERO;
    for (const { userId, discrepancy, closedAt, gapReason, ...till } of shifts) {
      const closed = closedAt !== null && closedAt < end;
      of(userId).tills.push({ ...till, closedAt: closed ? closedAt : null, gap: closed ? discrepancy : null, gapReason: closed ? gapReason : null });
    }

    const ids = [...people.keys()].filter((id): id is string => id !== null);
    const users = await this.prisma.user.findMany({ where: { id: { in: ids }, agencyId: scope.agencyId }, select: { id: true, name: true } });
    const lines = [...people]
      // `employee` is null when the account is gone, or for entries older than their author.
      .map(([id, figures]) => ({ employee: users.find((user) => user.id === id) ?? null, ...figures }))
      .sort((x, y) => Number(!x.employee) - Number(!y.employee) || y.sales.comparedTo(x.sales) || y.collected.comparedTo(x.collected));
    const sum = (field: 'sales' | 'collected' | 'waiting' | 'givenBack') => lines.reduce<Money>((total, line) => total.plus(line[field]), ZERO);
    const tills = lines.flatMap((line) => line.tills);
    return {
      date,
      lines,
      total: {
        bookings: lines.reduce((total, line) => total + line.bookings, 0),
        toConfirm: lines.reduce((total, line) => total + line.toConfirm, 0),
        sales: sum('sales'),
        collected: sum('collected'),
        waiting: sum('waiting'),
        givenBack: sum('givenBack'),
        // One till short and another over do not make up for each other.
        missing: tills.reduce<Money>((total, { gap }) => (gap?.lt(0) ? total.plus(gap.abs()) : total), ZERO),
        extra: tills.reduce<Money>((total, { gap }) => (gap?.gt(0) ? total.plus(gap) : total), ZERO),
      },
    };
  }
}
