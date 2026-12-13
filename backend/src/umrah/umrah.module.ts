import { Module } from '@nestjs/common';
import { ActivityModule } from '../activity/activity.module.js';
import { FinanceModule } from '../finance/finance.module.js';
import { UmrahService } from './umrah.service.js';
import { UmrahController } from './umrah.controller.js';

@Module({
  imports: [ActivityModule, FinanceModule],
  controllers: [UmrahController],
  providers: [UmrahService],
})
export class UmrahModule {}
