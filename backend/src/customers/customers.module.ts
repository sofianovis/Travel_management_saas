import { Module } from '@nestjs/common';
import { ActivityModule } from '../activity/activity.module.js';
import { CustomersService } from './customers.service.js';
import { CustomersController } from './customers.controller.js';

@Module({
  imports: [ActivityModule],
  controllers: [CustomersController],
  providers: [CustomersService],
})
export class CustomersModule {}
