import { Body, Controller, HttpCode, HttpStatus, Post, Req, UseGuards } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { Request } from 'express';
import type { AuthUser } from '../common/auth/auth-user.js';
import { AuthService } from './auth.service.js';
import { CurrentUser } from './current-user.decorator.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';
import { readRefreshCookie } from './session-cookie.js';

/**
 * The signed-in user's own account. Rate limited like sign-in, so a session
 * left open cannot be used to guess the current password. Under /auth, the
 * only path the refresh cookie is sent to.
 */
@UseGuards(ThrottlerGuard)
@Controller('auth')
export class AccountController {
  constructor(private readonly authService: AuthService) {}

  /** Changes the caller's password and signs their other devices out. */
  @Post('password')
  @HttpCode(HttpStatus.NO_CONTENT)
  changePassword(@Body() dto: ChangePasswordDto, @CurrentUser() user: AuthUser, @Req() req: Request) {
    return this.authService.changePassword(user, dto.currentPassword, dto.newPassword, readRefreshCookie(req));
  }
}
