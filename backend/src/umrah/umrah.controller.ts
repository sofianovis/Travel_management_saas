import { Controller, Get, Post, Body, Patch, Param, Delete, Query, UseGuards , ForbiddenException} from '@nestjs/common';
import { UmrahService } from './umrah.service.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';

@UseGuards(JwtAuthGuard)
@Controller('umrah')
export class UmrahController {
  constructor(private readonly umrahService: UmrahService) {}

  @Post()
  create(@Body() data: any, @CurrentUser() user: any) {
    return this.umrahService.create(data, user.agencyId);
  }

  @Get()
  findAll(@Query('branchId') branchId: string, @CurrentUser() user: any) {
    const filterBranch = !['admin', 'superadmin'].includes(user.role) ? user.branchId : branchId;
    return this.umrahService.findAll(user.agencyId);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @CurrentUser() user: any) {
    const filterBranch = !['admin', 'superadmin'].includes(user.role) ? user.branchId : undefined;
    return this.umrahService.findOne(id, user.agencyId);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() data: any, @CurrentUser() user: any) {
    return this.umrahService.update(id, data, user.agencyId);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @CurrentUser() user: any) {
    if (user.role === 'employee' && !user.isSystemAdmin) throw new ForbiddenException('غير مصرح لك بالحذف. الصلاحية لمدير النظام فقط.');
    return this.umrahService.remove(id, user.agencyId);
  }

  // --- Pilgrims (Manifest) endpoints ---
  @Post(':id/book')
  bookPackage(@Param('id') id: string, @Body() data: any, @CurrentUser() user: any) {
    return this.umrahService.bookPackage(id, data, user.agencyId);
  }

  @Post(':id/pilgrims')
  addPilgrim(@Param('id') id: string, @Body() data: any, @CurrentUser() user: any) {
    return this.umrahService.addPilgrim(id, data, user.agencyId);
  }

  
  @Post(':id/cancel-booking')
  cancelBooking(@Param('id') id: string, @Body() data: any, @CurrentUser() user: any) {
    return this.umrahService.cancelBooking(id, data, user.agencyId, user.userId);
  }

  @Delete(':id/pilgrims/:pilgrimId')
  removePilgrim(@Param('id') id: string, @Param('pilgrimId') pilgrimId: string, @CurrentUser() user: any) {
    if (user.role === 'employee' && !user.isSystemAdmin) throw new ForbiddenException('غير مصرح لك بالحذف. الصلاحية لمدير النظام فقط.');
    return this.umrahService.removePilgrim(id, pilgrimId, user.agencyId);
  }

  @Patch(':id/pilgrims/:pilgrimId')
  updatePilgrim(@Param('id') id: string, @Param('pilgrimId') pilgrimId: string, @Body() data: any, @CurrentUser() user: any) {
    return this.umrahService.updatePilgrim(id, pilgrimId, data, user.agencyId);
  }
}
