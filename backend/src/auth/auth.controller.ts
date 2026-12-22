import { Body, Controller, HttpCode, HttpStatus, Post, Res, UseGuards } from '@nestjs/common';
import { SkipThrottle, Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { Response } from 'express';
import { AuthService, SignInStep, StartedSession } from './auth.service.js';
import { LoginDto } from './dto/login.dto.js';
import { TicketCodeDto, TicketDto } from './dto/two-factor.dto.js';
import { RegisterDto } from './dto/register.dto.js';
import { Public } from '../common/auth/access.decorators.js';
import { CODE_LIMIT, REGISTER_LIMIT } from './auth-throttle.js';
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
  constructor(private readonly authService: AuthService) {}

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
}
