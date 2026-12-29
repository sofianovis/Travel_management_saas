import { Controller, Get, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { AdminOnly } from '../common/auth/access.decorators.js';
import type { AuthUser } from '../common/auth/auth-user.js';
import { FirstStepsService } from './first-steps.service.js';

/** What a new agency still has to do, on its admins' home page. */
@AdminOnly()
@Controller('settings/first-steps')
export class FirstStepsController {
  constructor(private readonly service: FirstStepsService) {}

  @Get()
  find(@CurrentUser() user: AuthUser) {
    return this.service.find(user.agencyId);
  }

  /** Puts the list away, for all the admins of the agency. */
  @Post('hide')
  @HttpCode(HttpStatus.NO_CONTENT)
  hide(@CurrentUser() user: AuthUser) {
    return this.service.hide(user.agencyId);
  }
}
