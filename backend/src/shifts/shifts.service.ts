import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { ReadScope, scopeWhere } from '../common/auth/scope.js';
import { CASH_METHODS, SHIFT_CLOSED, SHIFT_OPEN } from './till.js';

/** Money is stored as Float until roadmap step 8: round sums to centimes. */
const toCentimes = (value: number) => Math.round(value * 100) / 100;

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
    if (existing) throw new ConflictException('لديك وردية مفتوحة بالفعل، يرجى إغلاقها أولاً');

    // TODO(roadmap step 8): a partial unique index (userId WHERE status = 'OPEN')
    // so two simultaneous requests cannot both open a shift.
    return this.prisma.tillShift.create({
      data: { userId, agencyId, branchId, startingCash, status: SHIFT_OPEN },
    });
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
      const sumOf = (type: string) => totals.find((t) => t.type === type)?._sum.amount ?? 0;

      // Income is 'دخل' everywhere it is written (the old code summed 'مدخول',
      // which never occurs, so cash income was always ignored).
      const expectedEndingCash = toCentimes(shift.startingCash + sumOf('دخل') - sumOf('مصروف'));
      const discrepancy = toCentimes(actualEndingCash - expectedEndingCash);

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
