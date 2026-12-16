import { Injectable, Logger } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { ReadScope, scopeWhere } from '../common/auth/scope.js';
import { addDays, businessDayStart } from '../common/dates.js';
import { pageArgs, type Page } from '../common/pagination.js';
import type { ListActivityQueryDto } from './dto/activity.dto.js';

const ENTRY_INCLUDE = { user: { select: { name: true, role: true } } } as const;
type ActivityEntry = Prisma.ActivityLogGetPayload<{ include: typeof ENTRY_INCLUDE }>;

@Injectable()
export class ActivityService {
  private readonly logger = new Logger(ActivityService.name);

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

  /** logAction without waiting: a failure is logged, and never fails the action it describes. */
  record(actor: { userId: string; agencyId: string; branchId: string | null }, action: string, details: string): void {
    this.logAction(actor.userId, actor.agencyId, actor.branchId, action, details)
      .catch((error: unknown) => this.logger.warn(`Activity log failed: ${String(error)}`));
  }

  /** One page of the audit trail, newest first. Days are Algerian calendar days, both included. */
  async findPage(scope: ReadScope, query: ListActivityQueryDto): Promise<Page<ActivityEntry>> {
    const where: Prisma.ActivityLogWhereInput = { ...scopeWhere(scope), userId: query.userId };
    if (query.from || query.to) {
      where.createdAt = {
        gte: query.from ? businessDayStart(query.from) : undefined,
        lt: query.to ? businessDayStart(addDays(query.to, 1)) : undefined,
      };
    }
    if (query.search) {
      const contains = { contains: query.search, mode: 'insensitive' as const };
      where.OR = [{ action: contains }, { details: contains }, { user: { name: contains } }];
    }
    const [items, total] = await this.prisma.$transaction([
      // The id settles entries written in the same millisecond, so pages never overlap.
      this.prisma.activityLog.findMany({ where, include: ENTRY_INCLUDE, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], ...pageArgs(query) }),
      this.prisma.activityLog.count({ where }),
    ]);
    return { items, total, page: query.page, pageSize: query.pageSize };
  }
}
