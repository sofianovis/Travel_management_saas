import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { UmrahPackagesService } from './umrah-packages.service.js';
import { UmrahBookingsService } from './umrah-bookings.service.js';
import { UmrahStepsService } from './umrah-steps.service.js';
import { Needs } from '../common/auth/access.decorators.js';
import { assertRight } from '../common/auth/rights.js';
import { SavedOnce } from '../common/saving/saved-once.js';
import type { AuthUser } from '../common/auth/auth-user.js';
import { UMRAH_COST_FIELDS } from '../common/serialization/response-serializer.js';
import { isAgencyAdmin } from '../common/auth/roles.js';
import { writeBranch } from '../common/auth/scope.js';
import type { LedgerActor } from '../finance/ledger.service.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import {
  BookingContractDto,
  CreatePackageDto,
  CreateUmrahBookingDto,
  InstalmentsDto,
  ListPackagesQueryDto,
  SeasonQueryDto,
  UmrahPaymentDto,
  UpdatePackageDto,
  UpdatePilgrimDto,
  WithdrawPilgrimsDto,
} from './dto/umrah.dto.js';
import { StepChangeDto } from './dto/umrah-step.dto.js';

/**
 * Umrah packages and their bookings are shared by the agency's branches.
 * Money received or refunded is filed under the caller's branch: staff
 * without a branch cannot move money (writeBranch refuses). An admin's goes
 * where their till is open (tillFor).
 */
const actorOf = (user: AuthUser): LedgerActor => ({
  userId: user.userId,
  agencyId: user.agencyId,
  branchId: writeBranch(user),
  anyBranch: isAgencyAdmin(user),
  rights: user.rights,
  refundLimit: user.refundLimit,
});

/** A programme's costs are set only by those who may see them ('profit.view'). */
const assertMaySetCosts = (user: AuthUser, dto: UpdatePackageDto) => {
  if (UMRAH_COST_FIELDS.some((field) => dto[field] !== undefined)) assertRight(user, 'profit.view');
};

@Controller('umrah')
export class UmrahController {
  constructor(
    private readonly packages: UmrahPackagesService,
    private readonly bookings: UmrahBookingsService,
    private readonly steps: UmrahStepsService,
  ) {}

  // --- Lists (declared before ':id', which would otherwise match them) ---

  /** One page of packages, with search, season and status filters, and sorting. */
  @Get()
  findPage(@Query() query: ListPackagesQueryDto, @CurrentUser() user: AuthUser) {
    return this.packages.findPage(user.agencyId, query);
  }

  /** Every package with light fields, for the dashboard and the navbar search. */
  @Get('summary')
  findSummary(@CurrentUser() user: AuthUser) {
    return this.packages.findSummary(user.agencyId);
  }

  /** The seasons the agency has packages in, latest first. */
  @Get('seasons')
  findSeasons(@CurrentUser() user: AuthUser) {
    return this.packages.findSeasons(user.agencyId);
  }

  /** The numbers on top of the Umrah page, for one season or all of them. */
  @Get('stats')
  stats(@Query() { season }: SeasonQueryDto, @CurrentUser() user: AuthUser) {
    return this.packages.stats(user.agencyId, season);
  }

  /** Every Umrah booking with its balance and travellers' names: debts, dashboard, search. */
  @Get('bookings')
  findBookings(@CurrentUser() user: AuthUser) {
    return this.bookings.findSummary(user.agencyId);
  }

  // --- Packages ---

  @Needs('umrah.manage')
  @SavedOnce()
  @Post()
  create(@Body() dto: CreatePackageDto, @CurrentUser() user: AuthUser) {
    assertMaySetCosts(user, dto);
    return this.packages.create(dto, user.agencyId, user.branchId);
  }

  /** The package with its bookings and manifest. */
  @Get(':id')
  findOne(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.packages.findOne(id, user.agencyId);
  }

  /** Prices, dates, opening and closing registration. */
  @Needs('umrah.manage')
  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdatePackageDto, @CurrentUser() user: AuthUser) {
    assertMaySetCosts(user, dto);
    return this.packages.update(id, dto, user);
  }

  /** Only a programme without pilgrims or money (409 otherwise). */
  @Needs('record.delete')
  @Delete(':id')
  remove(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.packages.remove(id, user);
  }

  // --- Bookings and pilgrims ---

  @SavedOnce()
  @Post(':id/bookings')
  book(@Param('id') id: string, @Body() dto: CreateUmrahBookingDto, @CurrentUser() user: AuthUser) {
    return this.bookings.create(id, dto, actorOf(user));
  }

  @SavedOnce()
  @Post('bookings/:bookingId/payments')
  @HttpCode(200)
  recordPayment(@Param('bookingId') bookingId: string, @Body() dto: UmrahPaymentDto, @CurrentUser() user: AuthUser) {
    return this.bookings.recordPayment(bookingId, dto, actorOf(user));
  }

  /** Other dates and amounts for what is left to pay. After the programme's balance date: 'payment.extend'. */
  @Patch('bookings/:bookingId/instalments')
  changeInstalments(@Param('bookingId') bookingId: string, @Body() dto: InstalmentsDto, @CurrentUser() user: AuthUser) {
    return this.bookings.changeInstalments(bookingId, dto, user);
  }

  @SavedOnce()
  @Post('bookings/:bookingId/withdraw')
  @HttpCode(200)
  withdraw(@Param('bookingId') bookingId: string, @Body() dto: WithdrawPilgrimsDto, @CurrentUser() user: AuthUser) {
    return this.bookings.withdraw(bookingId, dto, actorOf(user));
  }

  /** Whether the contract of a booking is signed, for everyone on it. Returns them. */
  @Patch('bookings/:bookingId/contract')
  signContract(@Param('bookingId') bookingId: string, @Body() dto: BookingContractDto, @CurrentUser() user: AuthUser) {
    return this.bookings.signContract(bookingId, dto.signed, user);
  }

  /** ONPO, insurance, Nusuk or visa of one or many pilgrims of a package. Returns them. */
  @Patch(':id/steps')
  changeStep(@Param('id') id: string, @Body() dto: StepChangeDto, @CurrentUser() user: AuthUser) {
    return this.steps.change(id, dto, user);
  }

  /** Kind (adult, child, infant), type of room, bus, mahram, papers or price of one pilgrim. */
  @Patch('pilgrims/:pilgrimId')
  updatePilgrim(@Param('pilgrimId') pilgrimId: string, @Body() dto: UpdatePilgrimDto, @CurrentUser() user: AuthUser) {
    return this.bookings.updatePilgrim(pilgrimId, dto, user);
  }
}
