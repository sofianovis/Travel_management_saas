import { Injectable, ForbiddenException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class ShiftsService {
  constructor(private prisma: PrismaService) {}

  async current(userId: string, agencyId: string) {
    const shift = await this.prisma.tillShift.findFirst({
      where: { userId, agencyId, status: 'OPEN' },
      include: {
        financeTransactions: true,
        generalBookings: true,
      }
    });
    return shift;
  }

  async open(userId: string, agencyId: string, branchId: string | undefined, startingCash: number) {
    const existing = await this.current(userId, agencyId);
    if (existing) {
      throw new ForbiddenException('You already have an open shift. Close it first.');
    }
    return this.prisma.tillShift.create({
      data: {
        userId,
        agencyId,
        branchId,
        startingCash,
        status: 'OPEN'
      }
    });
  }

  async close(id: string, userId: string, agencyId: string, actualEndingCash: number) {
    const shift = await this.prisma.tillShift.findUnique({
      where: { id },
      include: { financeTransactions: true }
    });
    
    if (!shift || shift.agencyId !== agencyId || shift.userId !== userId) {
      throw new NotFoundException('Shift not found or access denied');
    }
    
    if (shift.status === 'CLOSED') {
      throw new ForbiddenException('Shift is already closed');
    }

    // Calculate expected cash
    let incomes = 0;
    let expenses = 0;
    
    shift.financeTransactions.forEach((t: any) => {
      if (t.method === 'Cash' || t.method === 'كاش' || t.method === 'نقداً') {
         if (t.type === 'مدخول') incomes += t.amount;
         if (t.type === 'مصروف') expenses += t.amount;
      }
    });

    const expectedEndingCash = shift.startingCash + incomes - expenses;
    const discrepancy = actualEndingCash - expectedEndingCash;

    return this.prisma.tillShift.update({
      where: { id },
      data: {
        status: 'CLOSED',
        closedAt: new Date(),
        actualEndingCash,
        expectedEndingCash,
        discrepancy
      }
    });
  }

  async findAll(agencyId: string, branchId?: string, filterUserId?: string) {
    const where: any = { agencyId };
    if (branchId && branchId !== 'all') where.branchId = branchId;
    if (filterUserId) where.userId = filterUserId;
    
    return this.prisma.tillShift.findMany({
      where,
      orderBy: { openedAt: 'desc' },
      include: {
        user: { select: { name: true } }
      }
    });
  }
}
