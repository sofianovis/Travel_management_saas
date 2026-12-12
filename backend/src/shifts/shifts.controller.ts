import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ShiftsService } from './shifts.service.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { CloseShiftDto, OpenShiftDto } from './dto/shift.dto.js';

// TODO(roadmap step 5): move role and branch rules into a RolesGuard and a
// shared tenant-scope helper.
const isAgencyAdmin = (user: any) => ['admin', 'superadmin'].includes(user.role);

@UseGuards(JwtAuthGuard)
@Controller('shifts')
export class ShiftsController {
  constructor(private readonly service: ShiftsService) {}

  @Get('current')
  current(@CurrentUser() user: any) {
    return this.service.current(user.userId, user.agencyId);
  }

  @Post('open')
  open(@Body() dto: OpenShiftDto, @CurrentUser() user: any) {
    // Staff open their till in their own branch; admins may pick one of the agency's branches.
    const branchId = isAgencyAdmin(user) ? (dto.branchId ?? user.branchId ?? null) : (user.branchId ?? null);
    return this.service.open(user.userId, user.agencyId, branchId, dto.startingCash);
  }

  @Patch(':id/close')
  close(@Param('id') id: string, @Body() dto: CloseShiftDto, @CurrentUser() user: any) {
    return this.service.close(id, user.userId, user.agencyId, dto.actualEndingCash);
  }

  @Get()
  findAll(@Query('branchId') branchId: string, @Query('userId') filterUserId: string, @CurrentUser() user: any) {
    const filterBranch = isAgencyAdmin(user) ? (branchId === 'all' ? undefined : branchId) : user.branchId;
    return this.service.findAll(user.agencyId, filterBranch, filterUserId);
  }
}
