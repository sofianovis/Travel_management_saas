import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { ReadScope, scopeWhere } from '../common/auth/scope.js';

/** Most recent entries returned by the activity feed. */
const FEED_SIZE = 100;

@Injectable()
export class ActivityService {
  constructor(private prisma: PrismaService) {}

  /**
   * Records an action in the agency's audit trail. Callers do not await it
   * for the user's request to succeed; they log a warning if it fails.
   */
  async logAction(userId: string, agencyId: string, branchId: string | null, action: string, details: string) {
    if (!userId) return null;
    return this.prisma.activityLog.create({
      data: { userId, agencyId, branchId, action, details },
    });
  }

  getLogs(scope: ReadScope) {
    return this.prisma.activityLog.findMany({
      where: scopeWhere(scope),
      include: { user: { select: { name: true, role: true } } },
      orderBy: { createdAt: 'desc' },
      take: FEED_SIZE,
    });
  }
}
