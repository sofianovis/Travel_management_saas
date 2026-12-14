import { Controller, Get } from '@nestjs/common';
import { AuthService } from './auth.service.js';
import { CurrentUser } from './current-user.decorator.js';
import type { AuthUser } from '../common/auth/auth-user.js';

/**
 * Signed-in endpoints under /auth. Kept apart from AuthController, which is
 * public and rate limited as a whole.
 */
@Controller('auth')
export class SessionController {
  constructor(private readonly authService: AuthService) {}

  /** The current user, fresh from the database. */
  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.authService.currentUser(user);
  }
}
