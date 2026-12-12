import { Injectable } from '@nestjs/common';
import { ActivityService } from '../activity/activity.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class BookingsService {
  constructor(private prisma: PrismaService, private activityService: ActivityService) {}

  async create(data: any, agencyId: string, branchId: string, userId?: string) {
    if(userId) this.activityService.logAction(userId, agencyId, branchId, "حجز جديد", `تم تسجيل حجز جديد للعميل ${data.customerName}`).catch(()=>null);
    const booking = await this.prisma.generalBooking.create({ 
      data: { ...data, agencyId, branchId } 
    });

    if (data.paidAmount && data.paidAmount > 0) {
      await this.prisma.financeTransaction.create({
        data: {
          id: `TRX-${booking.id}`,
          agencyId,
          branchId,
          type: 'دخل',
          date: booking.date || new Date().toISOString().split('T')[0],
          category: 'مبيعات ' + (booking.type || 'عامة'),
          amount: data.paidAmount,
          method: 'Cash',
          status: 'مؤكد',
          ref: booking.id,
          notes: `دفعة حجز تلقائية: ${booking.customerName} - ${booking.type || ''}`,
          customerId: booking.customerId || undefined,
        }
      });
    }
    return booking;
  }

  findAll(agencyId: string, branchId?: string) {
    const where: any = { agencyId };
    if (branchId) where.branchId = branchId;
    return this.prisma.generalBooking.findMany({
      where,
      include: { },
      orderBy: { createdAt: 'desc' }
    });
  }

  findOne(id: string, agencyId: string, branchId?: string) {
    const where: any = { id, agencyId };
    if (branchId) where.branchId = branchId;
    return this.prisma.generalBooking.findFirst({ 
      where,
    });
  }

  async update(id: string, data: any, agencyId: string) {
    const bk = await this.prisma.generalBooking.findUnique({ where: { id }, include: { shift: true }});
    if (bk?.shift?.status === 'CLOSED') throw new Error('Cannot edit a booking belonging to a closed shift');
    const { id: _id, agencyId: _agencyId, branchId: _branchId, createdBy, createdById, customer, agency, branch, createdAt, updatedAt, shift, shiftId, ...cleanData } = data;
    return this.prisma.generalBooking.updateMany({
      where: { id, agencyId },
      data: cleanData,
    });
  }

  async remove(id: string, agencyId: string) {
    const bk = await this.prisma.generalBooking.findUnique({ where: { id }, include: { shift: true }});
    if (bk?.shift?.status === 'CLOSED') throw new Error('Cannot delete a booking belonging to a closed shift');
    return this.prisma.generalBooking.deleteMany({
      where: { id, agencyId },
    });
  }
}
