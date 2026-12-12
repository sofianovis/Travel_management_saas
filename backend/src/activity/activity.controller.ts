import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ActivityService } from './activity.service.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';

/**
 * Read-only: entries are written by the server when something happens
 * (bookings, finance, Umrah...). The former `POST /activity` let any
 * logged-in user add arbitrary lines to the audit trail, under their own
 * name but with any text; no page used it, so it was removed.
 */
@UseGuards(JwtAuthGuard)
@Controller('activity')
export class ActivityController {
  constructor(private readonly service: ActivityService) {}

  @Get()
  getLogs(@Query('branchId') branchId: string, @CurrentUser() user: any) {
    // Admins see every branch unless they pick one; staff see their own branch.
    // TODO(roadmap step 5): staff without a branch currently see the whole agency.
    const isAgencyAdmin = ['admin', 'superadmin'].includes(user.role);
    const targetBranch = isAgencyAdmin ? (branchId === 'all' ? undefined : branchId) : user.branchId;
    return this.service.getLogs(user.agencyId, targetBranch);
  }
}
