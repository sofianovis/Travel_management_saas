import { Injectable } from '@nestjs/common';
import { ActivityService } from '../activity/activity.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class FinanceService {
  constructor(private prisma: PrismaService, private activityService: ActivityService) {}

  create(data: any, agencyId: string, branchId: string, userId?: string) {
    if(userId) this.activityService.logAction(userId, agencyId, branchId, "إضافة مالية", `تمت إضافة حركة مالية بقيمة ${data.amount} دج (${data.type})`).catch((e)=>console.error("LOG ERROR:", e));
    return this.prisma.financeTransaction.create({ 
      data: { ...data, agencyId, branchId, createdById: userId } 
    });
  }

  findAll(agencyId: string, branchId?: string) {
    const where: any = { agencyId };
    if (branchId) where.branchId = branchId;
    return this.prisma.financeTransaction.findMany({
      where,
      include: { },
      orderBy: { date: 'desc' }
    });
  }

  findOne(id: string, agencyId: string, branchId?: string) {
    const where: any = { id, agencyId };
    if (branchId) where.branchId = branchId;
    return this.prisma.financeTransaction.findFirst({ 
      where,
    });
  }

  async update(id: string, data: any, agencyId: string) {
    const tx = await this.prisma.financeTransaction.findUnique({ where: { id }, include: { shift: true }});
    if (tx?.shift?.status === 'CLOSED') throw new Error('Cannot edit a transaction belonging to a closed shift');
    const { id: _id, agencyId: _agencyId, branchId: _branchId, createdBy, createdById, customer, agency, branch, createdAt, updatedAt, shift, shiftId, ...cleanData } = data;
    return this.prisma.financeTransaction.updateMany({
      where: { id, agencyId },
      data: cleanData,
    });
  }

  async remove(id: string, agencyId: string) {
    const tx = await this.prisma.financeTransaction.findUnique({ where: { id }, include: { shift: true }});
    if (tx?.shift?.status === 'CLOSED') throw new Error('Cannot delete a transaction belonging to a closed shift');
    return this.prisma.financeTransaction.deleteMany({
      where: { id, agencyId },
    });
  }
}
