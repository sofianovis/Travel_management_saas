import { Module } from '@nestjs/common';
import { FilesModule } from '../files/files.module.js';
import { ActivityModule } from '../activity/activity.module.js';
import { CustomersService } from './customers.service.js';
import { CustomersController } from './customers.controller.js';
import { CustomerImportController } from './customer-import.controller.js';
import { CustomerImportService } from './customer-import.service.js';

@Module({
  imports: [ActivityModule, FilesModule],
  controllers: [CustomerImportController, CustomersController],
  providers: [CustomersService, CustomerImportService],
})
export class CustomersModule {}
