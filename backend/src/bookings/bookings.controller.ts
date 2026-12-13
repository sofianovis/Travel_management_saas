import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { BookingsService } from './bookings.service.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { AdminOnly } from '../common/auth/access.decorators.js';
import type { AuthUser } from '../common/auth/auth-user.js';
import { readScope, writeBranch } from '../common/auth/scope.js';
import { CreateBookingDto, UpdateBookingDto } from './dto/booking.dto.js';

/** Sign-in and roles are enforced globally (see AppModule); branches by readScope/writeBranch. */
@Controller('bookings')
export class BookingsController {
  constructor(private readonly service: BookingsService) {}

  @Post()
  create(@Body() dto: CreateBookingDto, @CurrentUser() user: AuthUser) {
    return this.service.create(dto, user.agencyId, writeBranch(user, dto.branchId), user.userId);
  }

  @Get()
  findAll(@Query('branchId') branchId: string, @CurrentUser() user: AuthUser) {
    return this.service.findAll(readScope(user, branchId));
  }

  @Get(':id')
  findOne(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.service.findOne(id, readScope(user));
  }

  /** Staff may only edit records of their own branch (404 otherwise). */
  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateBookingDto, @CurrentUser() user: AuthUser) {
    return this.service.update(id, dto, readScope(user), user);
  }

  @AdminOnly()
  @Delete(':id')
  remove(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.service.remove(id, readScope(user), user);
  }
}
