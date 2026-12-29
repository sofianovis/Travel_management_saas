import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { ReadScope, scopeWhere } from '../common/auth/scope.js';
import { type Money, ZERO } from '../common/money.js';
import { addDays, businessDate, dateOnly } from '../common/dates.js';
import { byUrgency, dueOf, openPayments, type ExpectedPayment } from '../common/payment-due.js';
import { expectedPayments } from '../bookings/booking-rules.js';
import { agencyRules } from '../umrah/umrah-agency.js';
import { bookingTotals } from '../umrah/umrah-rules.js';
import { bookingPlan } from '../umrah/umrah-view.js';
import type { FinanceReportQueryDto } from './dto/finance.dto.js';
import { LAST_REMINDER, lastReminder } from './payment-reminders.service.js';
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

/** Which bookings: one customer's, or a single one. */
type BookingFilter = { customerId?: string; bookingId?: string; reference?: string };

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
   * in `late` and `next`; `reminded` is the last reminder. A cheque not cleared yet counts as paid until it
   * bounces. `reference`: a booking of another branch, known by the number on
   * the customer's receipt.
   */
  async debts(scope: ReadScope, about: BookingFilter = {}) {
    return (await this.balances(scope, about, 'open')).filter((debt) => debt.remaining.gt(0)).sort(byUrgency);
  }

  /**
   * Everything one customer booked and pays for, in every branch: what they
   * still owe first, the most urgent on top, then the rest, newest first.
   * `total` is what they pay in all, fees kept on a cancelled booking included.
   */
  async customerAccount(agencyId: string, customerId: string) {
    const all = await this.balances({ agencyId }, { customerId }, 'all');
    const owed = all.filter(({ remaining }) => remaining.gt(0)).sort(byUrgency);
    const settled = all.filter(({ remaining }) => !remaining.gt(0)).sort((x, y) => y.createdAt.getTime() - x.createdAt.getTime());
    const sum = (field: 'paidAmount' | 'pendingAmount' | 'remaining' | 'refundDue') => all.reduce((total, booking) => total.plus(booking[field]), ZERO);
    const [paid, remaining, refundDue] = [sum('paidAmount'), sum('remaining'), sum('refundDue')];
    // One line for each day: a flight and a hotel of the same trip are due together.
    const byDay = new Map<string, Money>();
    for (const { dueOn, amount } of owed.flatMap(({ dates }) => dates)) byDay.set(dueOn, (byDay.get(dueOn) ?? ZERO).plus(amount));
    const open = [...byDay].sort(([x], [y]) => (x < y ? -1 : 1)).map(([dueOn, amount]) => ({ dueOn, amount, paid: ZERO }));
    return {
      bookings: [...owed, ...settled],
      total: paid.plus(remaining).minus(refundDue),
      paid,
      pending: sum('pendingAmount'),
      remaining,
      refundDue,
      ...dueOf(open, businessDate()),
    };
  }

  /** Bookings of both kinds with what is paid and left on each. `open`: leaves out the general ones that are paid or cancelled. */
  private async balances(scope: ReadScope, { customerId, bookingId: id, reference }: BookingFilter, which: 'open' | 'all') {
    const [rules, bookings, umrah] = await Promise.all([
      agencyRules(this.prisma, scope.agencyId),
      this.prisma.generalBooking.findMany({
        where: { ...scopeWhere(scope), id, customerId, reference, ...(which === 'open' && { status: { not: 'cancelled' }, paymentStatus: { not: 'paid' } }) },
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
          refundDue: true,
          createdAt: true,
          branch: BRANCH_NAME,
          ledgerEntries: PENDING_ENTRIES,
          reminders: LAST_REMINDER,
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
          refundDue: true,
          paymentMethod: true,
          createdAt: true,
          terms: true,
          customer: { select: { name: true, phone: true } },
          package: { select: { id: true, name: true, departure: true, terms: true } },
          pilgrims: { select: { price: true } },
          instalments: { select: { dueOn: true, amount: true, withBalance: true } },
          branch: BRANCH_NAME,
          ledgerEntries: PENDING_ENTRIES,
          reminders: LAST_REMINDER,
        },
      }),
    ]);
    const today = businessDate();
    const byDate = (expected: ExpectedPayment[]) => ({ dates: openPayments(expected), ...dueOf(expected, today) });
    return [
      ...bookings.map(({ amount, type, destination, customer, ledgerEntries, reminders, status, payBefore, ...b }) => ({
        ...b,
        // The booking's own contact number first, then the customer file's.
        phone: b.phone || (customer?.phone ?? null),
        kind: 'booking' as const,
        bookingType: type,
        title: destination,
        packageId: null,
        total: amount,
        status: status as string | null,
        places: null as number | null,
        // What was kept on a cancelled one is a fee: nothing is owed.
        remaining: status === 'cancelled' ? ZERO : amount.minus(b.paidAmount),
        pendingAmount: sumOf(ledgerEntries),
        reminded: lastReminder(reminders),
        ...byDate(expectedPayments({ status, amount, paidAmount: b.paidAmount, payBefore, date: b.date })),
      })),
      ...umrah.map(({ ledgerEntries, reminders, ...booking }) => {
        const { id, reference, customerId, paidAmount, refundDue, paymentMethod, createdAt, customer, branch, package: pkg } = booking;
        const { total, remaining } = bookingTotals(booking);
        return {
          id,
          reference,
          customerId,
          paidAmount,
          refundDue,
          paymentMethod,
          createdAt,
          branch,
          status: null,
          places: booking.pilgrims.length,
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
        reminded: lastReminder(reminders),
          ...byDate(bookingPlan(booking, rules).expected),
        };
      }),
    ];
  }
}
