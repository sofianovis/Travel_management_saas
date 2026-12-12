import { Injectable } from '@nestjs/common';
import { ActivityService } from '../activity/activity.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class CustomersService {
  constructor(private prisma: PrismaService, private activityService: ActivityService) {}

  create(data: any, agencyId: string, branchId: string, userId?: string) {
    if(userId) this.activityService.logAction(userId, agencyId, branchId, "عميل جديد", `تمت إضافة العميل ${data.name}`).catch(()=>null);
    return this.prisma.customer.create({ 
      data: { ...data, agencyId, branchId, createdById: userId } 
    });
  }

  findAll(agencyId: string, ) {
    const where: any = { agencyId };
    
    
    return this.prisma.customer.findMany({
      where,
      include: { financeTransactions: true },
      orderBy: { joined: 'desc' }
    });
  }

  findOne(id: string, agencyId: string, ) {
    const where: any = { id, agencyId };
    

    return this.prisma.customer.findFirst({ 
      where,
      include: { financeTransactions: true },
    });
  }

  update(id: string, data: any, agencyId: string) {
    return this.prisma.customer.updateMany({
      where: { id, agencyId },
      data,
    });
  }

  remove(id: string, agencyId: string) {
    return this.prisma.customer.deleteMany({
      where: { id, agencyId },
    });
  }
}
