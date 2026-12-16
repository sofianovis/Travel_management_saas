import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { ReadScope, scopeWhere } from '../common/auth/scope.js';
import { CASH_METHOD, SHIFT_CLOSED, SHIFT_OPEN } from './till.js';
import { money } from '../common/money.js';
import { pageArgs, type Page } from '../common/pagination.js';
import { COUNTED, totalsOf } from '../finance/finance-rules.js';
import type { ListShiftsQueryDto } from './dto/shift.dto.js';

const ALREADY_OPEN = 'لديك وردية مفتوحة بالفعل، يرجى إغلاقها أولاً';

@Injectable()
export class ShiftsService {
  constructor(private prisma: PrismaService) {}

  /** The caller's open shift with its entries and the cash that should be in the drawer, or null. */
  async current(userId: string, agencyId: string) {
    const shift = await this.prisma.tillShift.findFirst({
      where: { userId, agencyId, status: SHIFT_OPEN },
      include: {
        branch: { select: { id: true, name: true } },
        financeTransactions: {
          select: { id: true, reference: true, type: true, category: true, amount: true, method: true, status: true, notes: true, createdAt: true },
          orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        },
      },
    });
    if (!shift) return null;
    const { income, expense, net } = await this.cashOf(this.prisma, shift.id);
    return { ...shift, cashIn: income, cashOut: expense, expectedCash: shift.startingCash.plus(net) };
  }

  async open(userId: string, agencyId: string, branchId: string | null, startingCash: number) {
    if (branchId) await this.assertBranchInAgency(branchId, agencyId);

    const existing = await this.prisma.tillShift.findFirst({
      where: { userId, agencyId, status: SHIFT_OPEN },
      select: { id: true },
    });
    if (existing) throw new ConflictException(ALREADY_OPEN);

    // The unique index "TillShift_one_open_per_user" (userId WHERE status = 'OPEN')
    // stops a simultaneous second request that passed the check above.
    try {
      return await this.prisma.tillShift.create({
        data: { userId, agencyId, branchId, startingCash, status: SHIFT_OPEN },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw new ConflictException(ALREADY_OPEN);
      throw error;
    }
  }

  /**
   * Closes the caller's own shift: computes the expected drawer balance from
   * the cash entries linked to it and records the counted amount and the gap.
   */
  async close(id: string, userId: string, agencyId: string, actualEndingCash: number) {
    return this.prisma.$transaction(async (tx) => {
      // Another user's shift, or another agency's, is reported as not found.
      const shift = await tx.tillShift.findFirst({ where: { id, agencyId, userId } });
      if (!shift) throw new NotFoundException('الوردية غير موجودة');
      if (shift.status === SHIFT_CLOSED) throw new ConflictException('هذه الوردية مغلقة بالفعل');

      // Exact decimal arithmetic: no float drift to round away.
      const expectedEndingCash = shift.startingCash.plus((await this.cashOf(tx, id)).net);
      const discrepancy = money(actualEndingCash).minus(expectedEndingCash);

      // Conditional update: if a parallel request closed it first, nothing changes.
      const { count } = await tx.tillShift.updateMany({
        where: { id, status: SHIFT_OPEN },
        data: { status: SHIFT_CLOSED, closedAt: new Date(), actualEndingCash, expectedEndingCash, discrepancy },
      });
      if (count === 0) throw new ConflictException('هذه الوردية مغلقة بالفعل');

      return tx.tillShift.findUniqueOrThrow({ where: { id } });
    });
  }

  /** One page of the shift history, latest first. */
  async findPage(scope: ReadScope, query: ListShiftsQueryDto): Promise<Page<unknown>> {
    const where: Prisma.TillShiftWhereInput = { ...scopeWhere(scope), userId: query.userId };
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

  /** Cash in and out during a shift. Card, transfer and cheque payments never enter the drawer. */
  private async cashOf(db: Pick<Prisma.TransactionClient, 'financeTransaction'>, shiftId: string) {
    const where = { shiftId, method: CASH_METHOD, ...COUNTED };
    const rows = await db.financeTransaction.groupBy({ by: ['type'], where, _sum: { amount: true } });
    return totalsOf(rows);
  }

  private async assertBranchInAgency(branchId: string, agencyId: string) {
    const branch = await this.prisma.branch.findFirst({ where: { id: branchId, agencyId }, select: { id: true } });
    // Same message for "missing" and "other agency": ids of other tenants cannot be probed.
    if (!branch) throw new BadRequestException('الفرع غير موجود');
  }
}
