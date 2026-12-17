import { Module } from '@nestjs/common';
import { FilesModule } from '../files/files.module.js';
import { ActivityModule } from '../activity/activity.module.js';
import { FinanceModule } from '../finance/finance.module.js';
import { BookingsService } from './bookings.service.js';
import { BookingsController } from './bookings.controller.js';

@Module({
  providers: [BookingsService],
  imports: [ActivityModule, FilesModule, FinanceModule],
  controllers: [BookingsController]
})
export class BookingsModule {}
