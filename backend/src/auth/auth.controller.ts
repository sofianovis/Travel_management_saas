import { Body, Controller, HttpCode, HttpStatus, Post, Res, UseGuards } from '@nestjs/common';
import { SkipThrottle, Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { Response } from 'express';
import { AuthService, StartedSession } from './auth.service.js';
import { LoginDto } from './dto/login.dto.js';
import { RegisterDto } from './dto/register.dto.js';
import { Public } from '../common/auth/access.decorators.js';
import { REGISTER_LIMIT } from './auth-throttle.js';
import { setRefreshCookie } from './session-cookie.js';

/** Puts the refresh token in its httpOnly cookie and returns only the JSON body. */
export function sendSession(res: Response, session: StartedSession) {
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

  @Post('register')
  @Throttle(REGISTER_LIMIT)
  @SkipThrottle({ account: true })
  async register(@Body() body: RegisterDto, @Res({ passthrough: true }) res: Response) {
    return sendSession(res, await this.authService.registerAgency(body));
  }
}
