import { Module } from '@nestjs/common';
import { ActivityModule } from '../activity/activity.module.js';
import { UmrahService } from './umrah.service.js';
import { UmrahController } from './umrah.controller.js';

@Module({
  imports: [ActivityModule],
  controllers: [UmrahController],
  providers: [UmrahService],
})
export class UmrahModule {}
