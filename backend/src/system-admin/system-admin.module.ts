import { Module } from '@nestjs/common';
import { SystemAdminController } from './system-admin.controller.js';
import { SystemAdminService } from './system-admin.service.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AuthModule } from '../auth/auth.module.js';

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [SystemAdminController],
  providers: [SystemAdminService],
})
export class SystemAdminModule {}
