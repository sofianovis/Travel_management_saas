import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post } from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { AdminOnly } from '../common/auth/access.decorators.js';
import { SavedOnce } from '../common/saving/saved-once.js';
import type { AuthUser } from '../common/auth/auth-user.js';
import { CreateUserDto, ReactivateUserDto, UpdateUserDto } from './dto/user.dto.js';
import { StaffService } from './staff.service.js';

/** Staff accounts of the agency: admins only. */
@AdminOnly()
@Controller('settings/users')
export class StaffController {
  constructor(private readonly service: StaffService) {}

  @Get()
  findAll(@CurrentUser() user: AuthUser) {
    return this.service.findAll(user.agencyId);
  }

  @SavedOnce()
  @Post()
  create(@Body() dto: CreateUserDto, @CurrentUser() user: AuthUser) {
    return this.service.create(user, dto);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateUserDto, @CurrentUser() user: AuthUser) {
    return this.service.update(user, id, dto);
  }

  /** Deactivates the account; what the person recorded keeps their name. */
  @Delete(':id')
  deactivate(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.service.deactivate(user, id);
  }

  /** Two-step sign-in off for someone who lost their phone. */
  @SavedOnce()
  @Post(':id/two-factor/reset')
  @HttpCode(HttpStatus.OK)
  resetTwoFactor(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.service.resetTwoFactor(user, id);
  }

  @SavedOnce()
  @Post(':id/reactivate')
  @HttpCode(HttpStatus.OK)
  reactivate(@Param('id') id: string, @Body() dto: ReactivateUserDto, @CurrentUser() user: AuthUser) {
    return this.service.reactivate(user, id, dto);
  }
}
