import { Controller, Get, Patch, Post, Delete, Body, Param } from '@nestjs/common';
import { SettingsService } from './settings.service.js';
import { AdminOnly } from '../common/auth/access.decorators.js';
import type { AuthUser } from '../common/auth/auth-user.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { UpdateSettingsDto } from './dto/update-settings.dto.js';
import { CreateBranchDto, UpdateBranchDto } from './dto/branch.dto.js';
import { CreateUserDto, UpdateUserDto } from './dto/user.dto.js';

/** Agency settings, branches, staff and billing: agency admins only, except reading the settings. */
@Controller('settings')
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get()
  getSettings(@CurrentUser() user: AuthUser) {
    return this.settingsService.getSettings(user.agencyId);
  }

  @AdminOnly()
  @Patch()
  updateSettings(@Body() data: UpdateSettingsDto, @CurrentUser() user: AuthUser) {
    return this.settingsService.updateSettings(user.agencyId, data);
  }

  // ==========================
  // BRANCHES
  // ==========================
  @AdminOnly()
  @Get('branches')
  getBranches(@CurrentUser() user: AuthUser) {
    return this.settingsService.getBranches(user.agencyId);
  }

  @AdminOnly()
  @Post('branches')
  createBranch(@Body() data: CreateBranchDto, @CurrentUser() user: AuthUser) {
    return this.settingsService.createBranch(user.agencyId, data);
  }

  @AdminOnly()
  @Patch('branches/:id')
  updateBranch(@Param('id') id: string, @Body() data: UpdateBranchDto, @CurrentUser() user: AuthUser) {
    return this.settingsService.updateBranch(user.agencyId, id, data);
  }

  @AdminOnly()
  @Delete('branches/:id')
  deleteBranch(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.settingsService.deleteBranch(user.agencyId, id);
  }

  // ==========================
  // USERS (EMPLOYEES)
  // ==========================
  @AdminOnly()
  @Get('users')
  getUsers(@CurrentUser() user: AuthUser) {
    return this.settingsService.getUsers(user.agencyId);
  }

  @AdminOnly()
  @Post('users')
  createUser(@Body() data: CreateUserDto, @CurrentUser() user: AuthUser) {
    return this.settingsService.createUser(user.agencyId, data);
  }

  @AdminOnly()
  @Patch('users/:id')
  updateUser(@Param('id') id: string, @Body() data: UpdateUserDto, @CurrentUser() user: AuthUser) {
    return this.settingsService.updateUser(user.agencyId, id, data, user.role);
  }

  @AdminOnly()
  @Delete('users/:id')
  deleteUser(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.settingsService.deleteUser(user.agencyId, id, user.role);
  }

  // ==========================
  // BILLING / INVOICES
  // ==========================
  @AdminOnly()
  @Get('invoices')
  getInvoices(@CurrentUser() user: AuthUser) {
    return this.settingsService.getInvoices(user.agencyId);
  }

  @AdminOnly()
  @Post('invoices/:id/simulate-pay')
  simulatePayment(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.settingsService.simulatePayment(user.agencyId, id);
  }
}

