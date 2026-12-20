import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { FinanceService } from './finance.service.js';
import { FinanceReportsService } from './finance-reports.service.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { AdminOnly } from '../common/auth/access.decorators.js';
import type { AuthUser } from '../common/auth/auth-user.js';
import { readScope, writeBranch } from '../common/auth/scope.js';
import {
  CreateFinanceDto,
  FinanceDebtsQueryDto,
  FinanceOverviewQueryDto,
  FinanceReportQueryDto,
  FinanceStatsQueryDto,
  ListFinanceQueryDto,
  SettleFinanceDto,
  UpdateFinanceDto,
  VoidFinanceDto,
} from './dto/finance.dto.js';

/**
 * Sign-in and roles are enforced globally (see AppModule); branches by
 * readScope/writeBranch. There is no DELETE: entries are voided (admins).
 */
@Controller('finance')
export class FinanceController {
  constructor(
    private readonly service: FinanceService,
    private readonly reports: FinanceReportsService,
  ) {}

  @Post()
  create(@Body() dto: CreateFinanceDto, @CurrentUser() user: AuthUser) {
    return this.service.create(dto, { userId: user.userId, agencyId: user.agencyId, branchId: writeBranch(user, dto.branchId) });
  }

  /** One page of the ledger, filtered and sorted by the database. */
  @Get()
  findPage(@Query() query: ListFinanceQueryDto, @CurrentUser() user: AuthUser) {
    return this.service.findPage(readScope(user, query.branchId), query);
  }

  // --- Static routes (declared before ':id', which would otherwise match them) ---

  /** The numbers on top of the finance page. */
  @Get('stats')
  stats(@Query() query: FinanceStatsQueryDto, @CurrentUser() user: AuthUser) {
    return this.reports.stats(readScope(user, query.branchId));
  }

  /** The dashboard's money. */
  @Get('overview')
  overview(@Query() query: FinanceOverviewQueryDto, @CurrentUser() user: AuthUser) {
    return this.reports.overview(readScope(user, query.branchId), query.period ?? 'all');
  }

  /**
   * Bookings with money still due: everyone's, or one customer's (the payment
   * form). The latter ignores an admin's branch filter, so no booking of
   * theirs is missed when they pay.
   */
  @Get('debts')
  debts(@Query() query: FinanceDebtsQueryDto, @CurrentUser() user: AuthUser) {
    return this.reports.debts(readScope(user, query.customerId ? 'all' : query.branchId), query.customerId);
  }

  /** Money in and out between two days (agency admins only, decided 2026-12-16). */
  @AdminOnly()
  @Get('report')
  report(@Query() query: FinanceReportQueryDto, @CurrentUser() user: AuthUser) {
    return this.reports.report(readScope(user, query.branchId), query);
  }

  // --- One entry ---

  @Get(':id')
  findOne(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.service.findOne(id, readScope(user));
  }

  /** Staff may only edit records of their own branch (404 otherwise). */
  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateFinanceDto, @CurrentUser() user: AuthUser) {
    return this.service.update(id, dto, readScope(user), user.userId);
  }

  /** A pending cheque or transfer cleared, or bounced. */
  @Post(':id/settle')
  @HttpCode(200)
  settle(@Param('id') id: string, @Body() dto: SettleFinanceDto, @CurrentUser() user: AuthUser) {
    return this.service.settle(id, dto, readScope(user), user.userId);
  }

  @AdminOnly()
  @Post(':id/void')
  @HttpCode(200)
  void(@Param('id') id: string, @Body() dto: VoidFinanceDto, @CurrentUser() user: AuthUser) {
    return this.service.void(id, dto, readScope(user), user.userId);
  }
}
