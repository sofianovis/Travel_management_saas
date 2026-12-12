import { Controller, Get, Query } from '@nestjs/common';
import { ActivityService } from './activity.service.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AuthUser } from '../common/auth/auth-user.js';
import { readScope } from '../common/auth/scope.js';

/**
 * Read-only: entries are written by the server when something happens
 * (bookings, finance, Umrah...). The former `POST /activity` let any
 * logged-in user add arbitrary lines to the audit trail; it was removed.
 */
@Controller('activity')
export class ActivityController {
  constructor(private readonly service: ActivityService) {}

  /** The agency for admins (or the branch they pick), the caller's branch for staff. */
  @Get()
  getLogs(@Query('branchId') branchId: string, @CurrentUser() user: AuthUser) {
    return this.service.getLogs(readScope(user, branchId));
  }
}
