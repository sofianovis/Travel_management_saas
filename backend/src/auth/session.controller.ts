import { Body, Controller, Get, HttpCode, HttpStatus, Patch, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { AuthService } from './auth.service.js';
import { CurrentUser } from './current-user.decorator.js';
import { LanguageDto } from './dto/language.dto.js';
import { Public } from '../common/auth/access.decorators.js';
import type { AuthUser } from '../common/auth/auth-user.js';
import { sendSession } from './auth.controller.js';
import { assertCsrfHeader, clearRefreshCookie, readRefreshCookie } from './session-cookie.js';
import { TwoFactorService } from './two-factor/two-factor.service.js';

/**
 * Session endpoints under /auth. Kept apart from AuthController, whose
 * password-guessing rate limits must not count the refresh calls every
 * page load makes (a refresh token is 256 random bits: nothing to guess).
 */
@Controller('auth')
export class SessionController {
  constructor(
    private readonly authService: AuthService,
    private readonly twoFactor: TwoFactorService,
  ) {}

  /** The current user, fresh from the database. */
  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.authService.currentUser(user);
  }

  /** Whether the caller's two-step sign-in is on, and how many recovery codes are left. */
  @Get('two-factor')
  twoFactorStatus(@CurrentUser() user: AuthUser) {
    return this.twoFactor.status(user);
  }

  /** Saves the language the caller reads the app in. */
  @Patch('language')
  @HttpCode(HttpStatus.NO_CONTENT)
  setLanguage(@Body() dto: LanguageDto, @CurrentUser() user: AuthUser) {
    return this.authService.setLanguage(user, dto.language);
  }

  /** New access token from the refresh cookie (called on page load and when the access token expires). */
  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    assertCsrfHeader(req);
    try {
      return sendSession(res, await this.authService.refresh(readRefreshCookie(req)));
    } catch (error) {
      clearRefreshCookie(res); // a dead cookie is not sent again
      throw error;
    }
  }

  /** Signs out: revokes the refresh token and deletes the cookie. */
  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    assertCsrfHeader(req);
    await this.authService.logout(readRefreshCookie(req));
    clearRefreshCookie(res);
  }
}
