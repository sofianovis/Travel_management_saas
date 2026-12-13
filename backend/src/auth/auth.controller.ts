import { Body, Controller, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import { SkipThrottle, Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { AuthService } from './auth.service.js';
import { LoginDto } from './dto/login.dto.js';
import { RegisterDto } from './dto/register.dto.js';
import { Public } from '../common/auth/access.decorators.js';
import { REGISTER_LIMIT } from './auth-throttle.js';

/** Public endpoints, rate limited (see auth-throttle.ts). */
@Public()
@UseGuards(ThrottlerGuard)
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(@Body() body: LoginDto) {
    return this.authService.login(body.email, body.password);
  }

  @Post('register')
  @Throttle(REGISTER_LIMIT)
  @SkipThrottle({ account: true })
  register(@Body() body: RegisterDto) {
    return this.authService.registerAgency(body);
  }
}
