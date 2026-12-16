import { Module } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ResponseSerializerInterceptor } from './common/serialization/response-serializer.js';
import { JwtAuthGuard, RolesGuard } from './common/auth/guards.js';
import { FilesModule } from './files/files.module.js';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { SettingsModule } from './settings/settings.module.js';
import { CustomersModule } from './customers/customers.module.js';
import { ActivityModule } from './activity/activity.module.js';
import { UmrahModule } from './umrah/umrah.module.js';
import { FinanceModule } from './finance/finance.module.js';
import { BookingsModule } from './bookings/bookings.module.js';
import { AuthModule } from './auth/auth.module.js';
import { SystemAdminModule } from './system-admin/system-admin.module.js';
import { LookupsModule } from './lookups/lookups.module.js';
import { ShiftsModule } from './shifts/shifts.module.js';
import { TasksModule } from './tasks/tasks.module.js';

@Module({
  imports: [PrismaModule, SettingsModule, CustomersModule,
    ActivityModule, UmrahModule, FinanceModule, BookingsModule, AuthModule, SystemAdminModule, LookupsModule, ShiftsModule, TasksModule, FilesModule],
  controllers: [AppController],
  providers: [
    AppService,
    // Order matters: sign-in first (puts the user on the request), then roles.
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    // Decimal money -> number, date-only columns -> "YYYY-MM-DD" (step 8).
    { provide: APP_INTERCEPTOR, useClass: ResponseSerializerInterceptor },
  ],
})
export class AppModule {}
