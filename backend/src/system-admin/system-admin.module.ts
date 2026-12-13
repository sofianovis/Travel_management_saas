import { Module } from '@nestjs/common';
import { SystemAdminController } from './system-admin.controller.js';
import { SystemAdminService } from './system-admin.service.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { FilesModule } from '../files/files.module.js';
import { ActivityModule } from '../activity/activity.module.js';

@Module({
  imports: [PrismaModule, AuthModule, ActivityModule, FilesModule],
  controllers: [SystemAdminController],
  providers: [SystemAdminService],
})
export class SystemAdminModule {}
