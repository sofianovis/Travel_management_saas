import { Body, Controller, HttpCode, HttpStatus, Post, Req, UseGuards } from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { Request } from 'express';
import type { AuthUser } from '../common/auth/auth-user.js';
import { AuthService } from './auth.service.js';
import { CurrentUser } from './current-user.decorator.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';
import { TwoFactorCodeDto, TwoFactorDisableDto, TwoFactorPasswordDto } from './dto/two-factor.dto.js';
import { readRefreshCookie } from './session-cookie.js';
import { CODE_LIMIT } from './auth-throttle.js';
import { TwoFactorService } from './two-factor/two-factor.service.js';

/**
 * The signed-in user's own account. Rate limited like sign-in, so a session
 * left open cannot be used to guess the current password. Under /auth, the
 * only path the refresh cookie is sent to.
 */
@UseGuards(ThrottlerGuard)
@Controller('auth')
export class AccountController {
  constructor(
    private readonly authService: AuthService,
    private readonly twoFactor: TwoFactorService,
  ) {}

  /** Changes the caller's password and signs their other devices out. */
  @Post('password')
  @HttpCode(HttpStatus.NO_CONTENT)
  changePassword(@Body() dto: ChangePasswordDto, @CurrentUser() user: AuthUser, @Req() req: Request) {
    return this.authService.changePassword(user, dto.currentPassword, dto.newPassword, readRefreshCookie(req));
  }

  /** Two-step sign-in, step 1 (password again): the QR code to scan. */
  @Post('two-factor/setup')
  @HttpCode(HttpStatus.OK)
  startTwoFactor(@Body() dto: TwoFactorPasswordDto, @CurrentUser() user: AuthUser) {
    return this.twoFactor.startSignedIn(user, dto.password);
  }

  /** Step 2: the first code turns it on; returns the recovery codes and signs the other devices out. */
  @Post('two-factor/enable')
  @HttpCode(HttpStatus.OK)
  @Throttle(CODE_LIMIT)
  enableTwoFactor(@Body() dto: TwoFactorCodeDto, @CurrentUser() user: AuthUser, @Req() req: Request) {
    return this.twoFactor.enableSignedIn(user, dto.code, readRefreshCookie(req));
  }

  /** Turns it off: the password and a code. */
  @Post('two-factor/disable')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Throttle(CODE_LIMIT)
  disableTwoFactor(@Body() dto: TwoFactorDisableDto, @CurrentUser() user: AuthUser) {
    return this.twoFactor.disable(user, dto.password, dto.code);
  }

  /** Ten new recovery codes; the old ones stop working. */
  @Post('two-factor/recovery-codes')
  @HttpCode(HttpStatus.OK)
  @Throttle(CODE_LIMIT)
  renewRecoveryCodes(@Body() dto: TwoFactorCodeDto, @CurrentUser() user: AuthUser) {
    return this.twoFactor.renewRecoveryCodes(user, dto.code);
  }
}
