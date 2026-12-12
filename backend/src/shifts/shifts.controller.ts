import { Controller, Get, Post, Body, Patch, Param, UseGuards, Query } from '@nestjs/common';
import { ShiftsService } from './shifts.service.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';

@UseGuards(JwtAuthGuard)
@Controller('shifts')
export class ShiftsController {
  constructor(private readonly service: ShiftsService) {}

  @Get('current')
  current(@CurrentUser() user: any) {
    return this.service.current(user.userId, user.agencyId);
  }

  @Post('open')
  open(@Body() data: any, @CurrentUser() user: any) {
    const branchId = !['admin', 'superadmin'].includes(user.role) ? user.branchId : (data.branchId || user.branchId);
    return this.service.open(user.userId, user.agencyId, branchId, data.startingCash || 0);
  }

  @Patch(':id/close')
  close(@Param('id') id: string, @Body() data: any, @CurrentUser() user: any) {
    return this.service.close(id, user.userId, user.agencyId, data.actualEndingCash || 0);
  }

  @Get()
  findAll(@Query('branchId') branchId: string, @Query('userId') filterUserId: string, @CurrentUser() user: any) {
    const filterBranch = !['admin', 'superadmin'].includes(user.role) ? user.branchId : (branchId === 'all' ? undefined : branchId);
    return this.service.findAll(user.agencyId, filterBranch, filterUserId);
  }
}
