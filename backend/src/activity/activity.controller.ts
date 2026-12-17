import { Controller, Get, Query } from '@nestjs/common';
import { ActivityService } from './activity.service.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AuthUser } from '../common/auth/auth-user.js';
import { AdminOnly } from '../common/auth/access.decorators.js';
import { readScope } from '../common/auth/scope.js';
import { ListActivityQueryDto } from './dto/activity.dto.js';

/**
 * Read-only: entries are written by the server when something happens
 * (bookings, finance, Umrah...). The former `POST /activity` let any
 * logged-in user add arbitrary lines to the audit trail; it was removed.
 */
@Controller('activity')
export class ActivityController {
  constructor(private readonly service: ActivityService) {}

  /** Admins only: the whole agency, or the branch they pick. */
  @AdminOnly()
  @Get()
  findPage(@Query() query: ListActivityQueryDto, @CurrentUser() user: AuthUser) {
    return this.service.findPage(readScope(user, query.branchId), query);
  }
}
