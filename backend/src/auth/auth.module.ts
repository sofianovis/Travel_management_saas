import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { AuthController } from './auth.controller.js';
import { SessionController } from './session.controller.js';
import { AuthService } from './auth.service.js';
import { JwtStrategy } from './jwt.strategy.js';
import { RefreshTokensService } from './refresh-tokens.service.js';
import { env } from '../config/env.js';
import { AuthThrottlerModule } from './auth-throttle.js';

@Module({
  imports: [
    PassportModule,
    AuthThrottlerModule,
    // registerAsync: the secret is read when the module is instantiated,
    // after main.ts has validated the environment, never at import time.
    JwtModule.registerAsync({
      useFactory: () => ({
        secret: env().JWT_SECRET,
        signOptions: { expiresIn: env().JWT_EXPIRES_IN as `${number}${'s' | 'm' | 'h' | 'd'}` },
      }),
    }),
  ],
  controllers: [AuthController, SessionController],
  providers: [AuthService, JwtStrategy, RefreshTokensService],
  // JwtModule is exported so other modules (e.g. system-admin impersonation)
  // sign tokens with the same, single source of configuration.
  exports: [AuthService, JwtModule],
})
export class AuthModule {}
