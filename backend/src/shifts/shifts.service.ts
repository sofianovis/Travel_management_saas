import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { assertOpenBranch } from '../common/auth/open-branch.js';
import { can } from '../common/auth/rights.js';
import { ReadScope, readScope } from '../common/auth/scope.js';
import type { AuthUser } from '../common/auth/auth-user.js';
import { CASH_METHOD, SHIFT_CLOSED, SHIFT_OPEN, TILL_USED_DAYS, tillMoved, type CashRule } from './till.js';
import { money, ZERO, type Money } from '../common/money.js';
import { pageArgs, type Page } from '../common/pagination.js';
import { COUNTED, totalsOf } from '../finance/finance-rules.js';
import type { CloseShiftDto, ListShiftsQueryDto } from './dto/shift.dto.js';
import { later, say } from '../common/i18n/language.js';

const ALREADY_OPEN = later('لديك وردية مفتوحة بالفعل، يرجى إغلاقها أولاً', 'Vous avez déjà une caisse ouverte. Fermez-la d’abord');
const ALREADY_CLOSED = later('هذه الوردية مغلقة بالفعل', 'Cette caisse est déjà fermée');
const NOT_FOUND = later('الوردية غير موجودة', 'Caisse introuvable');

/** A shift with its entries, as its window and its printed sheet show it. */
const SHIFT_DETAILS = {
  user: { select: { name: true } },
  branch: { select: { id: true, name: true } },
  financeTransactions: {
    select: {
      id: true, reference: true, type: true, category: true, amount: true, method: true, status: true, statusNote: true, statusChangedAt: true,
      notes: true, ref: true, createdAt: true,
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
  },
} as const satisfies Prisma.TillShiftInclude;
type DetailedShift = Prisma.TillShiftGetPayload<{ include: typeof SHIFT_DETAILS }>;

/**
 * The shift with its cash. A closed one never changes: an entry cancelled
 * afterwards still counts in what was expected that day, and is marked
 * `cancelledAfter`, so the sheet always adds up to what was signed.
 */
export function shiftView({ financeTransactions, ...shift }: DetailedShift) {
  const { closedAt } = shift;
  const entries = financeTransactions.map(({ statusChangedAt, ...entry }) => ({
    ...entry,
    cancelledAfter: entry.status === 'voided' && closedAt !== null && statusChangedAt !== null && statusChangedAt > closedAt,
  }));
  const cash = entries.filter((e) => e.method === CASH_METHOD && (e.status === COUNTED.status || e.cancelledAfter));
  const sum = (type: string) => cash.filter((e) => e.type === type).reduce<Money>((total, e) => total.plus(e.amount), ZERO);
  const [cashIn, cashOut] = [sum('income'), sum('expense')];
  return {
    ...shift,
    financeTransactions: entries,
    cashIn,
    cashOut,
    expectedCash: shift.expectedEndingCash ?? shift.startingCash.plus(cashIn).minus(cashOut),
  };
}

/** The tills a request may see: one's own, or the branch's with the right to see its whole journal (decided 2026-12-27). */
function tillScope(user: AuthUser, requestedBranch?: string): Pick<ReadScope, 'agencyId' | 'branchId'> & { userId?: string } {
  if (can(user, 'journal.all')) return readScope(user, requestedBranch);
  return { agencyId: user.agencyId, userId: user.userId };
}

@Injectable()
export class ShiftsService {
  constructor(private prisma: PrismaService) {}

  /** The caller's open shift with its entries and the cash that should be in the drawer, or null. */
  async current(userId: string, agencyId: string) {
    const shift = await this.prisma.tillShift.findFirst({ where: { userId, agencyId, status: SHIFT_OPEN }, include: SHIFT_DETAILS });
    return shift && shiftView(shift);
  }

  /**
   * What a payment window needs to know: the caller's open till, and what the
   * agency wants when there is none ('none': it does not use tills).
   */
  async status(userId: string, agencyId: string): Promise<{ shift: { id: string; branchId: string | null } | null; rule: CashRule | 'none' }> {
    const since = new Date(Date.now() - TILL_USED_DAYS * 86_400_000);
    const [shift, settings, used] = await Promise.all([
      this.prisma.tillShift.findFirst({ where: { userId, agencyId, status: SHIFT_OPEN }, select: { id: true, branchId: true } }),
      this.prisma.agencySettings.findUnique({ where: { agencyId }, select: { cashWithoutTill: true } }),
      this.prisma.tillShift.findFirst({
        where: { agencyId, OR: [{ status: SHIFT_OPEN }, { openedAt: { gte: since } }, { closedAt: { gte: since } }] },
        select: { id: true },
      }),
    ]);
    if (settings?.cashWithoutTill === 'refuse') return { shift, rule: 'refuse' };
    return { shift, rule: used ? 'warn' : 'none' };
  }

  async open(userId: string, agencyId: string, branchId: string | null, startingCash: number) {
    if (branchId) await assertOpenBranch(this.prisma, branchId, agencyId);

    const existing = await this.prisma.tillShift.findFirst({
      where: { userId, agencyId, status: SHIFT_OPEN },
      select: { id: true },
    });
    if (existing) throw new ConflictException(ALREADY_OPEN());

    // The unique index "TillShift_one_open_per_user" (userId WHERE status = 'OPEN')
    // stops a simultaneous second request that passed the check above.
    try {
      return await this.prisma.tillShift.create({
        data: { userId, agencyId, branchId, startingCash, status: SHIFT_OPEN },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw new ConflictException(ALREADY_OPEN());
      throw error;
    }
  }

  /**
   * Closes the caller's own shift: computes the expected drawer balance from
   * the cash entries linked to it and records the counted amount and the gap,
   * with the reason for it. `expectedCash` is what the page showed: when an
   * entry arrived since, the person counts against the new amount first.
   */
  async close(id: string, userId: string, agencyId: string, { actualEndingCash, expectedCash, gapReason }: CloseShiftDto) {
    return this.prisma.$transaction(async (tx) => {
      // Entries being recorded in this till are waited for, and later ones find it closed (tillFor).
      await tx.$queryRaw`SELECT "id" FROM "TillShift" WHERE "id" = ${id} AND "userId" = ${userId} FOR UPDATE`;
      // Another user's shift, or another agency's, is reported as not found.
      const shift = await tx.tillShift.findFirst({ where: { id, agencyId, userId } });
      if (!shift) throw new NotFoundException(NOT_FOUND());
      if (shift.status === SHIFT_CLOSED) throw new ConflictException(ALREADY_CLOSED());

      // Exact decimal arithmetic: no float drift to round away.
      const expectedEndingCash = shift.startingCash.plus(await this.cashOf(tx, id));
      if (expectedCash !== undefined && !expectedEndingCash.eq(expectedCash)) throw tillMoved(expectedEndingCash);
      const discrepancy = money(actualEndingCash).minus(expectedEndingCash);
      if (!discrepancy.isZero() && !gapReason) throw new BadRequestException(say(
        `المبلغ المعدود يختلف عن المتوقع بـ ${discrepancy.abs()} د.ج: اكتب السبب`,
        `Le montant compté diffère du montant attendu de ${discrepancy.abs()} DA : indiquez le motif`,
      ));

      // Conditional update: if a parallel request closed it first, nothing changes.
      const { count } = await tx.tillShift.updateMany({
        where: { id, status: SHIFT_OPEN },
        data: {
          status: SHIFT_CLOSED, closedAt: new Date(), actualEndingCash, expectedEndingCash, discrepancy,
          gapReason: discrepancy.isZero() ? null : gapReason,
        },
      });
      if (count === 0) throw new ConflictException(ALREADY_CLOSED());

      return shiftView(await tx.tillShift.findUniqueOrThrow({ where: { id }, include: SHIFT_DETAILS }));
    });
  }

  /** One shift with its entries, to read or print again. One's own stay readable after a move to another branch. */
  async findOne(id: string, user: AuthUser) {
    const shift = await this.prisma.tillShift.findFirst({
      where: { id, agencyId: user.agencyId, OR: [{ userId: user.userId }, tillScope(user)] },
      include: SHIFT_DETAILS,
    });
    if (!shift) throw new NotFoundException(NOT_FOUND());
    return shiftView(shift);
  }

  /** One page of the shift history, latest first. */
  async findPage(user: AuthUser, query: ListShiftsQueryDto): Promise<Page<unknown>> {
    const where: Prisma.TillShiftWhereInput = { AND: [tillScope(user, query.branchId), { userId: query.userId }] };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.tillShift.findMany({
        where,
        orderBy: [{ openedAt: 'desc' }, { id: 'asc' }],
        include: { user: { select: { name: true } }, branch: { select: { name: true } } },
        ...pageArgs(query),
      }),
      this.prisma.tillShift.count({ where }),
    ]);
    return { items, total, page: query.page, pageSize: query.pageSize };
  }

  /** Cash in, less cash out, during a shift. Card, transfer and cheque payments never enter the drawer. */
  private async cashOf(db: Pick<Prisma.TransactionClient, 'financeTransaction'>, shiftId: string) {
    const where = { shiftId, method: CASH_METHOD, ...COUNTED };
    const rows = await db.financeTransaction.groupBy({ by: ['type'], where, _sum: { amount: true } });
    return totalsOf(rows).net;
  }
}
