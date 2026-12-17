import { Module } from '@nestjs/common';
import { FilesModule } from '../files/files.module.js';
import { ActivityModule } from '../activity/activity.module.js';
import { CustomersService } from './customers.service.js';
import { CustomersController } from './customers.controller.js';

@Module({
  imports: [ActivityModule, FilesModule],
  controllers: [CustomersController],
  providers: [CustomersService],
})
export class CustomersModule {}
