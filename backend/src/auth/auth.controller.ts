import { Body, Controller, Get, HttpCode, HttpStatus, Post, Res, UseGuards } from '@nestjs/common';
import { SkipThrottle, Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { Response } from 'express';
import { AuthService, SignInStep, StartedSession } from './auth.service.js';
import { LoginDto } from './dto/login.dto.js';
import { TicketCodeDto, TicketDto } from './dto/two-factor.dto.js';
import { RegisterDto } from './dto/register.dto.js';
import { PasswordResetConfirmDto, PasswordResetRequestDto } from './dto/password-reset.dto.js';
import { PasswordResetService } from './password-reset/password-reset.service.js';
import { Public } from '../common/auth/access.decorators.js';
import { CODE_LIMIT, REGISTER_LIMIT, RESET_LIMIT } from './auth-throttle.js';
import { setRefreshCookie } from './session-cookie.js';

/** Puts the refresh token in its httpOnly cookie and returns only the JSON body. */
export function sendSession(res: Response, session: StartedSession | SignInStep) {
  if (session.refresh) setRefreshCookie(res, session.refresh);
  return session.body;
}

/** Public endpoints, rate limited (see auth-throttle.ts). */
@Public()
@UseGuards(ThrottlerGuard)
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly passwordReset: PasswordResetService,
  ) {}

  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(@Body() body: LoginDto, @Res({ passthrough: true }) res: Response) {
    return sendSession(res, await this.authService.login(body.email, body.password));
  }

  /** Second step of a sign-in: the code from the phone app, or a recovery code. */
  @Post('login/code')
  @HttpCode(HttpStatus.OK)
  @Throttle(CODE_LIMIT)
  async loginCode(@Body() body: TicketCodeDto, @Res({ passthrough: true }) res: Response) {
    return sendSession(res, await this.authService.loginWithCode(body.ticket, body.code));
  }

  /** The platform admin without two-step sign-in sets it up before entering: the QR code... */
  @Post('login/setup')
  @HttpCode(HttpStatus.OK)
  loginSetup(@Body() body: TicketDto) {
    return this.authService.loginSetup(body.ticket);
  }

  /** ...and its first code, which signs in. */
  @Post('login/enable')
  @HttpCode(HttpStatus.OK)
  @Throttle(CODE_LIMIT)
  async loginEnable(@Body() body: TicketCodeDto, @Res({ passthrough: true }) res: Response) {
    return sendSession(res, await this.authService.loginEnable(body.ticket, body.code));
  }

  @Post('register')
  @Throttle(REGISTER_LIMIT)
  @SkipThrottle({ account: true })
  async register(@Body() body: RegisterDto, @Res({ passthrough: true }) res: Response) {
    return sendSession(res, await this.authService.registerAgency(body));
  }

  /** Whether "forgot password" works here (off in production until email is set up). */
  @Get('password-reset')
  @SkipThrottle()
  passwordResetAvailable() {
    return { available: this.passwordReset.available };
  }

  /** "Forgot password": the same empty answer whether the address has an account or not. */
  @Post('password-reset')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Throttle(RESET_LIMIT)
  requestPasswordReset(@Body() body: PasswordResetRequestDto) {
    this.passwordReset.request(body.email);
  }

  /** The link from the email: sets the new password; sign-in happens on the sign-in page. */
  @Post('password-reset/confirm')
  @HttpCode(HttpStatus.NO_CONTENT)
  confirmPasswordReset(@Body() body: PasswordResetConfirmDto) {
    return this.passwordReset.confirm(body.token, body.password);
  }
}
