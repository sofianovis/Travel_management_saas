import { Module } from '@nestjs/common';
import { ActivityModule } from '../activity/activity.module.js';
import { FinanceService } from './finance.service.js';
import { FinanceReportsService } from './finance-reports.service.js';
import { FinanceController } from './finance.controller.js';
import { LedgerService } from './ledger.service.js';
import { PaymentRemindersService } from './payment-reminders.service.js';
import { ProfitReportService } from './profit-report.service.js';

@Module({
  imports: [ActivityModule],
  controllers: [FinanceController],
  providers: [FinanceService, FinanceReportsService, ProfitReportService, PaymentRemindersService, LedgerService],
  // LedgerService is the only writer of automatic entries (bookings, Umrah).
  exports: [LedgerService],
})
export class FinanceModule {}
