import { Module } from '@nestjs/common';
import { ActivityModule } from '../activity/activity.module.js';
import { FinanceModule } from '../finance/finance.module.js';
import { UmrahFlightsController } from './umrah-flights.controller.js';
import { UmrahFlightsService } from './umrah-flights.service.js';
import { UmrahRoomsController } from './umrah-rooms.controller.js';
import { UmrahRoomsService } from './umrah-rooms.service.js';
import { UmrahPackagesService } from './umrah-packages.service.js';
import { UmrahBookingsService } from './umrah-bookings.service.js';
import { UmrahStepsService } from './umrah-steps.service.js';
import { UmrahController } from './umrah.controller.js';

@Module({
  imports: [ActivityModule, FinanceModule],
  // The flights first: 'umrah/:id' would otherwise answer for 'umrah/flights'.
  controllers: [UmrahFlightsController, UmrahRoomsController, UmrahController],
  providers: [UmrahPackagesService, UmrahBookingsService, UmrahStepsService, UmrahRoomsService, UmrahFlightsService],
})
export class UmrahModule {}
