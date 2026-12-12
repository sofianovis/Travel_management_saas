import { Controller, Get, Post, Body, UseGuards, Query } from '@nestjs/common';
import { ActivityService } from './activity.service.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';

@UseGuards(JwtAuthGuard)
@Controller('activity')
export class ActivityController {
  constructor(private readonly service: ActivityService) {}

  @Get()
  getLogs(@Query('branchId') branchId: string, @CurrentUser() user: any) {
    // Admins can see all branches if they don't specify one
    const targetBranch = !['admin', 'superadmin'].includes(user.role) ? user.branchId : (branchId === 'all' ? undefined : branchId);
    return this.service.getLogs(user.agencyId, targetBranch);
  }

  @Post()
  logAction(@Body() body: { action: string; details: string; branchId?: string }, @CurrentUser() user: any) {
    const targetBranch = !['admin', 'superadmin'].includes(user.role) ? user.branchId : (body.branchId || user.branchId);
    return this.service.logAction(user.userId, user.agencyId, targetBranch || null, body.action, body.details);
  }
}
