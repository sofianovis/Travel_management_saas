import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ShiftsService } from './shifts.service.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { SavedOnce } from '../common/saving/saved-once.js';
import type { AuthUser } from '../common/auth/auth-user.js';
import { writeBranch } from '../common/auth/scope.js';
import { CloseShiftDto, ListShiftsQueryDto, OpenShiftDto } from './dto/shift.dto.js';

/**
 * A till shift belongs to its user: only they see it as current and close it.
 * Others' shifts are read with 'journal.all', in one's branches.
 */
@Controller('shifts')
export class ShiftsController {
  constructor(private readonly service: ShiftsService) {}

  @Get('current')
  current(@CurrentUser() user: AuthUser) {
    return this.service.current(user.userId, user.agencyId);
  }

  /** Whether the caller's till is open, and what the agency wants when it is not. */
  @Get('status')
  status(@CurrentUser() user: AuthUser) {
    return this.service.status(user.userId, user.agencyId);
  }

  @SavedOnce()
  @Post('open')
  open(@Body() dto: OpenShiftDto, @CurrentUser() user: AuthUser) {
    // Staff open their till in their own branch; admins may pick one of the agency's branches.
    return this.service.open(user.userId, user.agencyId, writeBranch(user, dto.branchId), dto.startingCash);
  }

  @SavedOnce()
  @Patch(':id/close')
  close(@Param('id') id: string, @Body() dto: CloseShiftDto, @CurrentUser() user: AuthUser) {
    return this.service.close(id, user.userId, user.agencyId, dto);
  }

  /** Shift history, paged: one's own, or everyone's in one's branches with 'journal.all'. */
  @Get()
  findPage(@Query() query: ListShiftsQueryDto, @CurrentUser() user: AuthUser) {
    return this.service.findPage(user, query);
  }

  // Static routes above must stay before ':id'.

  @Get(':id')
  findOne(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.service.findOne(id, user);
  }
}
