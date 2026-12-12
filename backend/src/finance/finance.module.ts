import { Module } from '@nestjs/common';
import { ActivityModule } from '../activity/activity.module.js';
import { FinanceService } from './finance.service.js';
import { FinanceController } from './finance.controller.js';

@Module({
  imports: [ActivityModule],
  controllers: [FinanceController],
  providers: [FinanceService],
})
export class FinanceModule {}
