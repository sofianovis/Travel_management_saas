import { Module } from '@nestjs/common';
import { ActivityModule } from '../activity/activity.module.js';
import { BookingsService } from './bookings.service.js';
import { BookingsController } from './bookings.controller.js';

@Module({
  providers: [BookingsService],
  imports: [ActivityModule],
  controllers: [BookingsController]
})
export class BookingsModule {}
