import { ShiftsController } from './shifts.controller.js';
import { Module } from '@nestjs/common';
import { ShiftsService } from './shifts.service.js';

@Module({
  providers: [ShiftsService],
  controllers: [ShiftsController]
})
export class ShiftsModule {}
