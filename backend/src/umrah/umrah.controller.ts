import { Body, Controller, Delete, ForbiddenException, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { Actor, UmrahService } from './umrah.service.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import {
  BookPackageDto,
  CancelBookingDto,
  CreatePackageDto,
  CreatePilgrimDto,
  UpdatePackageDto,
  UpdatePilgrimDto,
} from './dto/umrah.dto.js';

// TODO(roadmap step 5): move role rules into a RolesGuard.
const assertMayDelete = (user: any) => {
  if (user.role === 'employee' && !user.isSystemAdmin) {
    throw new ForbiddenException('غير مصرح لك بالحذف. الصلاحية لمدير النظام فقط.');
  }
};
const actorOf = (user: any): Actor => ({ userId: user.userId, agencyId: user.agencyId, branchId: user.branchId ?? null });

@UseGuards(JwtAuthGuard)
@Controller('umrah')
export class UmrahController {
  constructor(private readonly umrahService: UmrahService) {}

  @Post()
  create(@Body() dto: CreatePackageDto, @CurrentUser() user: any) {
    return this.umrahService.create(dto, user.agencyId);
  }

  @Get()
  findAll(@CurrentUser() user: any) {
    return this.umrahService.findAll(user.agencyId);
  }

  // Declared before ':id' routes for readability; the segment counts differ anyway.
  /** Manifest edits from the Umrah page (visa, room, bus...). */
  @Patch('pilgrims/:pilgrimId')
  updatePilgrimById(@Param('pilgrimId') pilgrimId: string, @Body() dto: UpdatePilgrimDto, @CurrentUser() user: any) {
    return this.umrahService.updatePilgrim(pilgrimId, dto, user.agencyId);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @CurrentUser() user: any) {
    return this.umrahService.findOne(id, user.agencyId);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdatePackageDto, @CurrentUser() user: any) {
    return this.umrahService.update(id, dto, user.agencyId);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @CurrentUser() user: any) {
    assertMayDelete(user);
    return this.umrahService.remove(id, user.agencyId);
  }

  // --- Bookings and pilgrims (manifest) ---

  @Post(':id/book')
  bookPackage(@Param('id') id: string, @Body() dto: BookPackageDto, @CurrentUser() user: any) {
    return this.umrahService.bookPackage(id, dto, actorOf(user));
  }

  @Post(':id/cancel-booking')
  cancelBooking(@Param('id') id: string, @Body() dto: CancelBookingDto, @CurrentUser() user: any) {
    return this.umrahService.cancelBooking(id, dto, actorOf(user));
  }

  @Post(':id/pilgrims')
  addPilgrim(@Param('id') id: string, @Body() dto: CreatePilgrimDto, @CurrentUser() user: any) {
    return this.umrahService.addPilgrim(id, dto, actorOf(user));
  }

  @Patch(':id/pilgrims/:pilgrimId')
  updatePilgrim(
    @Param('id') id: string,
    @Param('pilgrimId') pilgrimId: string,
    @Body() dto: UpdatePilgrimDto,
    @CurrentUser() user: any,
  ) {
    return this.umrahService.updatePilgrim(pilgrimId, dto, user.agencyId, id);
  }

  @Delete(':id/pilgrims/:pilgrimId')
  removePilgrim(@Param('id') id: string, @Param('pilgrimId') pilgrimId: string, @CurrentUser() user: any) {
    assertMayDelete(user);
    return this.umrahService.removePilgrim(id, pilgrimId, user.agencyId);
  }
}
