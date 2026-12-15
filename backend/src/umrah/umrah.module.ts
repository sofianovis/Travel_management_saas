import { Module } from '@nestjs/common';
import { ActivityModule } from '../activity/activity.module.js';
import { FinanceModule } from '../finance/finance.module.js';
import { UmrahPackagesService } from './umrah-packages.service.js';
import { UmrahBookingsService } from './umrah-bookings.service.js';
import { UmrahController } from './umrah.controller.js';

@Module({
  imports: [ActivityModule, FinanceModule],
  controllers: [UmrahController],
  providers: [UmrahPackagesService, UmrahBookingsService],
})
export class UmrahModule {}
