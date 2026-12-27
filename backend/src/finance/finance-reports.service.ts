import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { ReadScope, scopeWhere } from '../common/auth/scope.js';
import { ZERO } from '../common/money.js';
import { addDays, businessDate, dateOnly } from '../common/dates.js';
import { byUrgency, dueOf, openPayments, type ExpectedPayment } from '../common/payment-due.js';
import { expectedPayments } from '../bookings/booking-rules.js';
import { agencyRules } from '../umrah/umrah-agency.js';
import { bookingTotals } from '../umrah/umrah-rules.js';
import { bookingPlan } from '../umrah/umrah-view.js';
import type { FinanceReportQueryDto } from './dto/finance.dto.js';
import { assertPeriod, balancesOf, COUNTED, periodStart, REFUND_CATEGORY, totalsOf, type OverviewPeriod } from './finance-rules.js';

const TOP_CUSTOMERS = 3;
const RECENT_ENTRIES = 4;
const CHART_DAYS = 7;

/** What customers paid, less what they got back: income and refunds only, not the agency's other expenses. */
const FROM_CUSTOMERS: Prisma.FinanceTransactionWhereInput = { ...COUNTED, OR: [{ type: 'income' }, { category: REFUND_CATEGORY }] };

/** The cheques of a booking the bank has not cleared yet. */
const BRANCH_NAME = { select: { id: true, name: true } } as const;
const PENDING_ENTRIES = { where: { status: 'pending' }, select: { amount: true } } as const;
const sumOf = (entries: Array<{ amount: Prisma.Decimal }>) => entries.reduce((sum, entry) => sum.plus(entry.amount), ZERO);

/** Read-only sums over the ledger, worked out by the database (audit P3). Only entries that count are added up. */
@Injectable()
export class FinanceReportsService {
  constructor(private prisma: PrismaService) {}

  /** The numbers on top of the finance page. */
  async stats(scope: ReadScope) {
    const where = scopeWhere(scope);
    const [rows, pending] = await Promise.all([
      this.prisma.financeTransaction.groupBy({ by: ['type', 'method'], where: { ...where, ...COUNTED }, _sum: { amount: true } }),
      this.prisma.financeTransaction.aggregate({
        where: { ...where, status: 'pending' },
        _sum: { amount: true },
        _count: { _all: true },
      }),
    ]);
    return {
      ...totalsOf(rows),
      balances: balancesOf(rows),
      pending: { amount: pending._sum.amount ?? ZERO, count: pending._count._all },
    };
  }

  /** Money in and out between two days, by category and by payment method. */
  async report(scope: ReadScope, { from, to }: Pick<FinanceReportQueryDto, 'from' | 'to'>) {
    assertPeriod(from, to);
    const where = { ...scopeWhere(scope), ...COUNTED, countedOn: { gte: dateOnly(from), lte: dateOnly(to) } };
    const [categories, methods] = await Promise.all([
      this.prisma.financeTransaction.groupBy({
        by: ['type', 'category'],
        where,
        _sum: { amount: true },
        _count: { _all: true },
        orderBy: { _sum: { amount: 'desc' } },
      }),
      this.prisma.financeTransaction.groupBy({ by: ['method', 'type'], where, _sum: { amount: true } }),
    ]);
    return {
      from,
      to,
      ...totalsOf(categories),
      categories: categories.map((c) => ({ type: c.type, category: c.category, amount: c._sum.amount ?? ZERO, count: c._count._all })),
      methods: [...new Set(methods.map((m) => m.method))].map((method) => ({
        method,
        ...totalsOf(methods.filter((m) => m.method === method)),
      })),
    };
  }

  /** The dashboard's money: collected in the period, this month and day by day, best customers, latest entries. */
  async overview(scope: ReadScope, period: OverviewPeriod, now = new Date()) {
    const where = { ...scopeWhere(scope), ...FROM_CUSTOMERS };
    const today = businessDate(now);
    const since = (day: string | undefined) => ({ ...where, countedOn: { gte: dateOnly(day), lte: dateOnly(today) } });
    const collectedSince = async (day: string | undefined) => {
      const rows = await this.prisma.financeTransaction.groupBy({ by: ['type'], where: since(day), _sum: { amount: true } });
      return totalsOf(rows).net;
    };

    const firstDay = addDays(today, 1 - CHART_DAYS);
    const [collected, collectedThisMonth, byDay, byCustomer, recent] = await Promise.all([
      collectedSince(periodStart(period, today)),
      collectedSince(periodStart('month', today)),
      this.prisma.financeTransaction.groupBy({ by: ['countedOn', 'type'], where: since(firstDay), _sum: { amount: true } }),
      this.prisma.financeTransaction.groupBy({ by: ['customerId', 'type'], where: { ...where, customerId: { not: null } }, _sum: { amount: true } }),
      this.prisma.financeTransaction.findMany({
        where: { ...scopeWhere(scope), status: { not: 'voided' } },
        select: { id: true, reference: true, type: true, category: true, status: true, amount: true, date: true, notes: true, notesFr: true },
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        take: RECENT_ENTRIES,
      }),
    ]);

    const customers = [...new Set(byCustomer.map((r) => r.customerId!))]
      .map((id) => ({ id, paid: totalsOf(byCustomer.filter((r) => r.customerId === id)).net }))
      .filter((c) => c.paid.gt(0))
      .sort((x, y) => y.paid.comparedTo(x.paid))
      .slice(0, TOP_CUSTOMERS);
    const names = await this.prisma.customer.findMany({
      where: { id: { in: customers.map((c) => c.id) } },
      select: { id: true, name: true, phone: true },
    });

    return {
      collected,
      collectedThisMonth,
      days: Array.from({ length: CHART_DAYS }, (_, i) => {
        const day = addDays(firstDay, i);
        return { date: day, collected: totalsOf(byDay.filter((r) => r.countedOn?.toISOString().slice(0, 10) === day)).net };
      }),
      topCustomers: customers.map((c) => ({ ...names.find((n) => n.id === c.id), ...c })),
      recent,
    };
  }

  /**
   * Every booking with money still due, the most urgent first (byUrgency):
   * general bookings the caller may see, and Umrah bookings (shared by the
   * agency's branches). `dates` is what is left to pay on each day, summed up
   * in `late` and `next`. A cheque not cleared yet counts as paid until it
   * bounces. `reference`: a booking of another branch, known by the number on
   * the customer's receipt.
   */
  async debts(scope: ReadScope, { customerId, bookingId: id, reference }: { customerId?: string; bookingId?: string; reference?: string } = {}) {
    const [rules, bookings, umrah] = await Promise.all([
      agencyRules(this.prisma, scope.agencyId),
      this.prisma.generalBooking.findMany({
        where: { ...scopeWhere(scope), id, customerId, reference, status: { not: 'cancelled' }, paymentStatus: { not: 'paid' } },
        select: {
          id: true,
          reference: true,
          customerId: true,
          customerName: true,
          phone: true,
          customer: { select: { phone: true } },
          type: true,
          destination: true,
          date: true,
          payBefore: true,
          status: true,
          amount: true,
          paidAmount: true,
          paymentMethod: true,
          branch: BRANCH_NAME,
          ledgerEntries: PENDING_ENTRIES,
        },
      }),
      this.prisma.umrahBooking.findMany({
        where: { agencyId: scope.agencyId, id, customerId, reference },
        select: {
          id: true,
          reference: true,
          customerId: true,
          paidAmount: true,
          cancellationFees: true,
          paymentMethod: true,
          createdAt: true,
          terms: true,
          customer: { select: { name: true, phone: true } },
          package: { select: { id: true, name: true, departure: true, terms: true } },
          pilgrims: { select: { price: true } },
          instalments: { select: { dueOn: true, amount: true, withBalance: true } },
          branch: BRANCH_NAME,
          ledgerEntries: PENDING_ENTRIES,
        },
      }),
    ]);
    const today = businessDate();
    const byDate = (expected: ExpectedPayment[]) => ({ dates: openPayments(expected), ...dueOf(expected, today) });
    return [
      ...bookings.map(({ amount, type, destination, customer, ledgerEntries, status, payBefore, ...b }) => ({
        ...b,
        // The booking's own contact number first, then the customer file's.
        phone: b.phone || (customer?.phone ?? null),
        kind: 'booking' as const,
        bookingType: type,
        title: destination,
        packageId: null,
        total: amount,
        remaining: amount.minus(b.paidAmount),
        pendingAmount: sumOf(ledgerEntries),
        ...byDate(expectedPayments({ status, amount, paidAmount: b.paidAmount, payBefore, date: b.date })),
      })),
      ...umrah.map(({ ledgerEntries, ...booking }) => {
        const { id, reference, customerId, paidAmount, paymentMethod, customer, branch, package: pkg } = booking;
        const { total, remaining } = bookingTotals(booking);
        return {
          id,
          reference,
          customerId,
          paidAmount,
          paymentMethod,
          branch,
          kind: 'umrah' as const,
          customerName: customer.name,
          phone: customer.phone,
          bookingType: null,
          title: pkg.name,
          packageId: pkg.id,
          date: pkg.departure,
          total,
          remaining,
          pendingAmount: sumOf(ledgerEntries),
          ...byDate(bookingPlan(booking, rules).expected),
        };
      }),
    ]
      .filter((debt) => debt.remaining.gt(0))
      .sort(byUrgency);
  }
}
