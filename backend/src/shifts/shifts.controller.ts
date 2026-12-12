import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ShiftsService } from './shifts.service.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AuthUser } from '../common/auth/auth-user.js';
import { readScope, writeBranch } from '../common/auth/scope.js';
import { CloseShiftDto, OpenShiftDto } from './dto/shift.dto.js';

/** A till shift belongs to its user: only they see it as current and close it. */
@Controller('shifts')
export class ShiftsController {
  constructor(private readonly service: ShiftsService) {}

  @Get('current')
  current(@CurrentUser() user: AuthUser) {
    return this.service.current(user.userId, user.agencyId);
  }

  @Post('open')
  open(@Body() dto: OpenShiftDto, @CurrentUser() user: AuthUser) {
    // Staff open their till in their own branch; admins may pick one of the agency's branches.
    return this.service.open(user.userId, user.agencyId, writeBranch(user, dto.branchId), dto.startingCash);
  }

  @Patch(':id/close')
  close(@Param('id') id: string, @Body() dto: CloseShiftDto, @CurrentUser() user: AuthUser) {
    return this.service.close(id, user.userId, user.agencyId, dto.actualEndingCash);
  }

  /** Shift history: the agency for admins, the caller's branch for staff. */
  @Get()
  findAll(@Query('branchId') branchId: string, @Query('userId') filterUserId: string, @CurrentUser() user: AuthUser) {
    return this.service.findAll(readScope(user, branchId), filterUserId);
  }
}
