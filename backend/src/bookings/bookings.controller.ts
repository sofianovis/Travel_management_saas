import { Controller, Get, Post, Body, Patch, Param, Delete, Query, UseGuards , ForbiddenException} from '@nestjs/common';
import { BookingsService } from './bookings.service.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';

@UseGuards(JwtAuthGuard)
@Controller('bookings')
export class BookingsController {
  constructor(private readonly service: BookingsService) {}

  @Post()
  create(@Body() data: any, @CurrentUser() user: any) {
    const targetBranch = !['admin', 'superadmin'].includes(user.role) ? user.branchId : (data.branchId || user.branchId);
    return this.service.create(data, user.agencyId, targetBranch, user.userId);
  }

  @Get()
  findAll(@Query('branchId') branchId: string, @CurrentUser() user: any) {
    const filterBranch = !['admin', 'superadmin'].includes(user.role) ? user.branchId : (branchId === 'all' ? undefined : branchId);
    return this.service.findAll(user.agencyId, filterBranch);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @CurrentUser() user: any) {
    const filterBranch = !['admin', 'superadmin'].includes(user.role) ? user.branchId : undefined;
    return this.service.findOne(id, user.agencyId, filterBranch);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() data: any, @CurrentUser() user: any) {
    return this.service.update(id, data, user.agencyId);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @CurrentUser() user: any) {
    if (user.role === 'employee' && !user.isSystemAdmin) throw new ForbiddenException('غير مصرح لك بالحذف. الصلاحية لمدير النظام فقط.');
    return this.service.remove(id, user.agencyId);
  }
}
