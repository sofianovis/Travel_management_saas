import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { BookingsService } from './bookings.service.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { Needs } from '../common/auth/access.decorators.js';
import { SavedOnce } from '../common/saving/saved-once.js';
import type { AuthUser } from '../common/auth/auth-user.js';
import { readScope, writeBranch } from '../common/auth/scope.js';
import { BookingPaymentDto, CancelBookingDto, CreateBookingDto, ListBookingsQueryDto, UpdateBookingDto } from './dto/booking.dto.js';

/** Sign-in and roles are enforced globally (see AppModule); branches by readScope/writeBranch. */
@Controller('bookings')
export class BookingsController {
  constructor(private readonly service: BookingsService) {}

  @SavedOnce()
  @Post()
  create(@Body() dto: CreateBookingDto, @CurrentUser() user: AuthUser) {
    return this.service.create(dto, writeBranch(user, dto.branchId), user);
  }

  /** One page of bookings, filtered and sorted by the database. */
  @Get()
  findPage(@Query() query: ListBookingsQueryDto, @CurrentUser() user: AuthUser) {
    return this.service.findPage(readScope(user, query.branchId), query);
  }

  /** Every booking, light fields only, for the dashboard and the navbar search. */
  @Get('summary')
  findSummary(@Query('branchId') branchId: string, @CurrentUser() user: AuthUser) {
    return this.service.findSummary(readScope(user, branchId));
  }

  /** The numbers on top of the bookings page. */
  @Get('stats')
  stats(@Query('branchId') branchId: string, @CurrentUser() user: AuthUser) {
    return this.service.stats(readScope(user, branchId));
  }

  /** Who travels today or in the next days, the first to leave first. */
  @Get('departures')
  departures(@Query('branchId') branchId: string, @CurrentUser() user: AuthUser) {
    return this.service.departures(readScope(user, branchId));
  }

  // Static routes above must stay before ':id'.

  @Get(':id')
  findOne(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.service.findOne(id, readScope(user));
  }

  /** Staff may only edit records of their own branch (404 otherwise). */
  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateBookingDto, @CurrentUser() user: AuthUser) {
    return this.service.update(id, dto, readScope(user), user);
  }

  /** A payment received, or a refund given, now. Answers with the updated booking. */
  @SavedOnce()
  @Post(':id/payments')
  @HttpCode(200)
  recordPayment(@Param('id') id: string, @Body() dto: BookingPaymentDto, @CurrentUser() user: AuthUser) {
    return this.service.recordPayment(id, dto, readScope(user), user);
  }

  /** Cancels a booking and refunds the part of the money the agency gives back. */
  @SavedOnce()
  @Post(':id/cancel')
  @HttpCode(200)
  cancel(@Param('id') id: string, @Body() dto: CancelBookingDto, @CurrentUser() user: AuthUser) {
    return this.service.cancel(id, dto, readScope(user), user);
  }

  /** Only a booking that never had money on it; the others are cancelled. */
  @Needs('record.delete')
  @Delete(':id')
  remove(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.service.remove(id, readScope(user), user);
  }
}
