import { Module } from '@nestjs/common';
import { LookupsService } from './lookups.service.js';
import { LookupsController } from './lookups.controller.js';
import { PrismaModule } from '../prisma/prisma.module.js';

@Module({
  imports: [PrismaModule],
  providers: [LookupsService],
  controllers: [LookupsController],
  exports: [LookupsService]
})
export class LookupsModule {}
