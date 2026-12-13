import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { Actor, UmrahService } from './umrah.service.js';
import { AdminOnly } from '../common/auth/access.decorators.js';
import type { AuthUser } from '../common/auth/auth-user.js';
import { writeBranch } from '../common/auth/scope.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import {
  BookPackageDto,
  CancelBookingDto,
  CreatePackageDto,
  CreatePilgrimDto,
  UpdatePackageDto,
  UpdatePilgrimDto,
} from './dto/umrah.dto.js';

/**
 * Umrah packages are shared by the agency's branches (no branch column).
 * Money received or refunded is filed under the caller's branch: staff
 * without a branch cannot book or cancel (writeBranch refuses).
 */
const actorOf = (user: AuthUser): Actor => ({ userId: user.userId, agencyId: user.agencyId, branchId: writeBranch(user) });

@Controller('umrah')
export class UmrahController {
  constructor(private readonly umrahService: UmrahService) {}

  @Post()
  create(@Body() dto: CreatePackageDto, @CurrentUser() user: AuthUser) {
    return this.umrahService.create(dto, user.agencyId, user.branchId);
  }

  @Get()
  findAll(@CurrentUser() user: AuthUser) {
    return this.umrahService.findAll(user.agencyId);
  }

  // Declared before ':id' routes for readability; the segment counts differ anyway.
  /** Manifest edits from the Umrah page (visa, room, bus...). */
  @Patch('pilgrims/:pilgrimId')
  updatePilgrimById(@Param('pilgrimId') pilgrimId: string, @Body() dto: UpdatePilgrimDto, @CurrentUser() user: AuthUser) {
    return this.umrahService.updatePilgrim(pilgrimId, dto, user.agencyId);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.umrahService.findOne(id, user.agencyId);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdatePackageDto, @CurrentUser() user: AuthUser) {
    return this.umrahService.update(id, dto, user.agencyId);
  }

  @AdminOnly()
  @Delete(':id')
  remove(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.umrahService.remove(id, user.agencyId);
  }

  // --- Bookings and pilgrims (manifest) ---

  @Post(':id/book')
  bookPackage(@Param('id') id: string, @Body() dto: BookPackageDto, @CurrentUser() user: AuthUser) {
    return this.umrahService.bookPackage(id, dto, actorOf(user));
  }

  @Post(':id/cancel-booking')
  cancelBooking(@Param('id') id: string, @Body() dto: CancelBookingDto, @CurrentUser() user: AuthUser) {
    return this.umrahService.cancelBooking(id, dto, actorOf(user));
  }

  @Post(':id/pilgrims')
  addPilgrim(@Param('id') id: string, @Body() dto: CreatePilgrimDto, @CurrentUser() user: AuthUser) {
    return this.umrahService.addPilgrim(id, dto, actorOf(user));
  }

  @Patch(':id/pilgrims/:pilgrimId')
  updatePilgrim(
    @Param('id') id: string,
    @Param('pilgrimId') pilgrimId: string,
    @Body() dto: UpdatePilgrimDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.umrahService.updatePilgrim(pilgrimId, dto, user.agencyId, id);
  }

  @AdminOnly()
  @Delete(':id/pilgrims/:pilgrimId')
  removePilgrim(@Param('id') id: string, @Param('pilgrimId') pilgrimId: string, @CurrentUser() user: AuthUser) {
    return this.umrahService.removePilgrim(id, pilgrimId, user.agencyId);
  }
}
