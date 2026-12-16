import { Body, Controller, Get, Patch } from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { AdminOnly } from '../common/auth/access.decorators.js';
import type { AuthUser } from '../common/auth/auth-user.js';
import { UpdateSettingsDto } from './dto/update-settings.dto.js';
import { SettingsService } from './settings.service.js';

/** The agency's details. Every member reads them (they are printed on receipts); admins change them. */
@Controller('settings')
export class SettingsController {
  constructor(private readonly service: SettingsService) {}

  @Get()
  getSettings(@CurrentUser() user: AuthUser) {
    return this.service.getSettings(user.agencyId);
  }

  @AdminOnly()
  @Patch()
  updateSettings(@Body() dto: UpdateSettingsDto, @CurrentUser() user: AuthUser) {
    return this.service.updateSettings(user, dto);
  }
}
