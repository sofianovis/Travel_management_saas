import { Body, Controller, Delete, ForbiddenException, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { BookingsService } from './bookings.service.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { CreateBookingDto, UpdateBookingDto } from './dto/booking.dto.js';

// TODO(roadmap step 5): move role and branch rules into a RolesGuard and a
// shared tenant-scope helper; update/delete are not branch-scoped yet (S8).
const isAgencyAdmin = (user: any) => ['admin', 'superadmin'].includes(user.role);

@UseGuards(JwtAuthGuard)
@Controller('bookings')
export class BookingsController {
  constructor(private readonly service: BookingsService) {}

  @Post()
  create(@Body() dto: CreateBookingDto, @CurrentUser() user: any) {
    // Staff always book in their own branch; admins may pick one of the agency's branches.
    const targetBranch = isAgencyAdmin(user) ? (dto.branchId ?? user.branchId ?? null) : (user.branchId ?? null);
    return this.service.create(dto, user.agencyId, targetBranch, user.userId);
  }

  @Get()
  findAll(@Query('branchId') branchId: string, @CurrentUser() user: any) {
    const filterBranch = isAgencyAdmin(user) ? (branchId === 'all' ? undefined : branchId) : user.branchId;
    return this.service.findAll(user.agencyId, filterBranch);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @CurrentUser() user: any) {
    const filterBranch = isAgencyAdmin(user) ? undefined : user.branchId;
    return this.service.findOne(id, user.agencyId, filterBranch);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateBookingDto, @CurrentUser() user: any) {
    return this.service.update(id, dto, user.agencyId);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @CurrentUser() user: any) {
    if (user.role === 'employee' && !user.isSystemAdmin) {
      throw new ForbiddenException('غير مصرح لك بالحذف. الصلاحية لمدير النظام فقط.');
    }
    return this.service.remove(id, user.agencyId);
  }
}
