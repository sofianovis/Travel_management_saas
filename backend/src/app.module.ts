import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { useRequestLanguage } from './common/i18n/language.js';
import { ResponseSerializerInterceptor } from './common/serialization/response-serializer.js';
import { SavedOnceInterceptor } from './common/saving/saved-once.js';
import { JwtAuthGuard, RolesGuard } from './common/auth/guards.js';
import { FilesModule } from './files/files.module.js';
import { HealthModule } from './health/health.module.js';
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
import { PassportsModule } from './passports/passports.module.js';

@Module({
  imports: [PrismaModule, SettingsModule, CustomersModule,
    ActivityModule, UmrahModule, FinanceModule, BookingsModule, AuthModule, SystemAdminModule, LookupsModule, ShiftsModule, TasksModule, FilesModule, PassportsModule, HealthModule],
  providers: [
    // Order matters: sign-in first (puts the user on the request), then roles.
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    // The first interceptor is the outer one: it keeps the answer as the page receives it.
    { provide: APP_INTERCEPTOR, useClass: SavedOnceInterceptor },
    // Decimal money -> number, date-only columns -> "YYYY-MM-DD" (step 8).
    { provide: APP_INTERCEPTOR, useClass: ResponseSerializerInterceptor },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    // Before the guards, so their refusals are in the caller's language too.
    consumer.apply(useRequestLanguage).forRoutes('{*path}');
  }
}
