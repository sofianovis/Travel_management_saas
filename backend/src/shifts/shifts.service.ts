import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { ReadScope, scopeWhere } from '../common/auth/scope.js';
import { CASH_METHODS, SHIFT_CLOSED, SHIFT_OPEN } from './till.js';
import { ZERO, money } from '../common/money.js';

const ALREADY_OPEN = 'لديك وردية مفتوحة بالفعل، يرجى إغلاقها أولاً';

@Injectable()
export class ShiftsService {
  constructor(private prisma: PrismaService) {}

  /** The caller's open shift with everything recorded in it, or null. */
  current(userId: string, agencyId: string) {
    return this.prisma.tillShift.findFirst({
      where: { userId, agencyId, status: SHIFT_OPEN },
      include: {
        financeTransactions: { orderBy: { createdAt: 'desc' } },
        generalBookings: true,
      },
    });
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

      const totals = await tx.financeTransaction.groupBy({
        by: ['type'],
        where: { shiftId: id, method: { in: [...CASH_METHODS] } },
        _sum: { amount: true },
      });
      const sumOf = (type: string) => totals.find((t) => t.type === type)?._sum.amount ?? ZERO;

      // Income is 'دخل' everywhere it is written (the old code summed 'مدخول',
      // which never occurs, so cash income was always ignored).
      // Exact decimal arithmetic: no float drift to round away.
      const expectedEndingCash = shift.startingCash.plus(sumOf('دخل')).minus(sumOf('مصروف'));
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

  findAll(scope: ReadScope, filterUserId?: string) {
    const where: Prisma.TillShiftWhereInput = {
      ...scopeWhere(scope),
      ...(filterUserId ? { userId: filterUserId } : {}),
    };
    // TODO(performance, roadmap step 14): paginate.
    return this.prisma.tillShift.findMany({
      where,
      orderBy: { openedAt: 'desc' },
      include: { user: { select: { name: true } } },
    });
  }

  private async assertBranchInAgency(branchId: string, agencyId: string) {
    const branch = await this.prisma.branch.findFirst({ where: { id: branchId, agencyId }, select: { id: true } });
    // Same message for "missing" and "other agency": ids of other tenants cannot be probed.
    if (!branch) throw new BadRequestException('الفرع غير موجود');
  }
}
