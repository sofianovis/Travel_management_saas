import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class ActivityService {
  constructor(private prisma: PrismaService) {}

  async logAction(userId: string, agencyId: string, branchId: string | null, action: string, details: string) {
    if (!userId) return null;
    return this.prisma.activityLog.create({
      data: {
        userId,
        agencyId,
        branchId,
        action,
        details
      }
    });
  }

  async getLogs(agencyId: string, branchId?: string) {
    const where: any = { agencyId };
    if (branchId) where.branchId = branchId;
    
    return this.prisma.activityLog.findMany({
      where,
      include: {
        user: { select: { name: true, role: true } }
      },
      orderBy: { createdAt: 'desc' },
      take: 100 // Get latest 100 logs
    });
  }
}
