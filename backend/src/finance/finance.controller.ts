import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { DayReportService } from './day-report.service.js';
import { FinanceService } from './finance.service.js';
import { FinanceReportsService } from './finance-reports.service.js';
import { PaymentRemindersService } from './payment-reminders.service.js';
import { ProfitReportService } from './profit-report.service.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { Needs } from '../common/auth/access.decorators.js';
import { SavedOnce } from '../common/saving/saved-once.js';
import type { AuthUser } from '../common/auth/auth-user.js';
import { isAgencyAdmin } from '../common/auth/roles.js';
import { journalScope, readScope, writeBranch } from '../common/auth/scope.js';
import {
  CreateFinanceDto,
  FinanceDayQueryDto,
  FinanceDebtsQueryDto,
  FinanceOverviewQueryDto,
  FinanceReportQueryDto,
  FinanceStatsQueryDto,
  ListFinanceQueryDto,
  ProfitReportQueryDto,
  ReminderDto,
  SettleFinanceDto,
  UpdateFinanceDto,
  VoidFinanceDto,
} from './dto/finance.dto.js';

/**
 * Sign-in and roles are enforced globally (see AppModule); branches by
 * readScope/writeBranch, the entries one may see by journalScope, and
 * rights (src/common/auth/rights.ts). There is no
 * DELETE: entries are voided, by whom void-rules.ts says.
 */
@Controller('finance')
export class FinanceController {
  constructor(
    private readonly service: FinanceService,
    private readonly reports: FinanceReportsService,
    private readonly profitReport: ProfitReportService,
    private readonly dayReport: DayReportService,
    private readonly reminders: PaymentRemindersService,
  ) {}

  @SavedOnce()
  @Post()
  create(@Body() dto: CreateFinanceDto, @CurrentUser() user: AuthUser) {
    return this.service.create(dto, {
      userId: user.userId,
      agencyId: user.agencyId,
      branchId: writeBranch(user, dto.branchId),
      // An admin who named no branch: where their till is.
      anyBranch: isAgencyAdmin(user) && !dto.branchId,
      rights: user.rights,
      refundLimit: user.refundLimit,
    });
  }

  /** One page of the ledger, filtered and sorted by the database. */
  @Get()
  findPage(@Query() query: ListFinanceQueryDto, @CurrentUser() user: AuthUser) {
    return this.service.findPage(journalScope(user, query.branchId), query, user);
  }

  // --- Static routes (declared before ':id', which would otherwise match them) ---

  /** The numbers on top of the finance page. */
  @Get('stats')
  stats(@Query() query: FinanceStatsQueryDto, @CurrentUser() user: AuthUser) {
    return this.reports.stats(journalScope(user, query.branchId));
  }

  /** The dashboard's money. */
  @Get('overview')
  overview(@Query() query: FinanceOverviewQueryDto, @CurrentUser() user: AuthUser) {
    return this.reports.overview(journalScope(user, query.branchId), query.period ?? 'all');
  }

  /** What each person sold, collected and gave back in a day, with their tills; one's own line without the right to the whole journal. */
  @Get('day')
  day(@Query() query: FinanceDayQueryDto, @CurrentUser() user: AuthUser) {
    return this.dayReport.report(journalScope(user, query.branchId), query.date);
  }

  /**
   * Bookings with money still due: everyone's, one customer's (the payment
   * form) or a single one (a printed receipt, a number typed in full). These cover the whole
   * agency for everyone: a branch may receive money for another one's booking
   * (decided 2026-12-27), and each debt names its branch.
   */
  @Get('debts')
  debts(@Query() query: FinanceDebtsQueryDto, @CurrentUser() user: AuthUser) {
    const { branchId, customerId, bookingId, reference } = query;
    const scope = readScope(user, branchId);
    const named = customerId || bookingId || reference;
    return this.reports.debts(named ? { agencyId: scope.agencyId } : scope, { customerId, bookingId, reference });
  }

  /** The customer of a booking, general or Umrah, was reminded of what is left to pay. */
  @SavedOnce()
  @Post('reminders/:bookingId')
  remind(@Param('bookingId') bookingId: string, @Body() dto: ReminderDto, @CurrentUser() user: AuthUser) {
    return this.reminders.record(bookingId, dto.channel, user);
  }

  /** The balance of one booking, general or Umrah, and what was paid and given back on it, cancelled lines included. */
  @Get('payments/:bookingId')
  payments(@Param('bookingId') bookingId: string, @CurrentUser() user: AuthUser) {
    return this.service.paymentsOf(bookingId, user);
  }

  /**
   * One customer's account: every booking of theirs with its balance, in any
   * branch (any may receive the money), what they owe in all and since when,
   * and their payments, for those who may read them.
   */
  @Get('customers/:customerId')
  async customerAccount(@Param('customerId') customerId: string, @CurrentUser() user: AuthUser) {
    const { agencyId } = readScope(user);
    // First: it refuses a customer of another agency (404).
    const payments = await this.service.paymentsOfCustomer(customerId, user);
    return { ...(await this.reports.customerAccount(agencyId, customerId)), ...payments };
  }

  /** Money in and out between two days, by category: it shows what the agency earns. */
  @Needs('profit.view')
  @Get('report')
  report(@Query() query: FinanceReportQueryDto, @CurrentUser() user: AuthUser) {
    return this.reports.report(journalScope(user, query.branchId), query);
  }

  /**
   * Sales, costs and profit of the bookings made in a period, then the
   * period's result after the agency's expenses (phase 1, piece 4). The whole
   * branch's numbers (readScope): see ProfitReportService.
   */
  @Needs('profit.view')
  @Get('profits')
  profits(@Query() query: ProfitReportQueryDto, @CurrentUser() user: AuthUser) {
    return this.profitReport.report(readScope(user, query.branchId), query);
  }

  // --- One entry ---

  @Get(':id')
  findOne(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.service.findOne(id, journalScope(user), user);
  }

  /** Staff may only edit records of their own branch (404 otherwise). */
  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateFinanceDto, @CurrentUser() user: AuthUser) {
    return this.service.update(id, dto, journalScope(user), user);
  }

  /** A pending cheque or transfer cleared, or bounced. */
  @SavedOnce()
  @Post(':id/settle')
  @HttpCode(200)
  settle(@Param('id') id: string, @Body() dto: SettleFinanceDto, @CurrentUser() user: AuthUser) {
    return this.service.settle(id, dto, journalScope(user), user);
  }

  /** An entry typed by mistake, or a customer's payment: who may is worked out from the entry (void-rules.ts). */
  @SavedOnce()
  @Post(':id/void')
  @HttpCode(200)
  void(@Param('id') id: string, @Body() dto: VoidFinanceDto, @CurrentUser() user: AuthUser) {
    return this.service.void(id, dto, user);
  }
}
