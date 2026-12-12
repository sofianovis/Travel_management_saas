import { Controller, Get, Patch, Post, Delete, Body, Param, UseGuards, ForbiddenException } from '@nestjs/common';
import { SettingsService } from './settings.service.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { UpdateSettingsDto } from './dto/update-settings.dto.js';
import { CreateBranchDto, UpdateBranchDto } from './dto/branch.dto.js';
import { CreateUserDto, UpdateUserDto } from './dto/user.dto.js';

@UseGuards(JwtAuthGuard)
@Controller('settings')
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get()
  getSettings(@CurrentUser() user: any) {
    return this.settingsService.getSettings(user.agencyId);
  }

  @Patch()
  updateSettings(@Body() data: UpdateSettingsDto, @CurrentUser() user: any) {
    if (!['admin', 'superadmin'].includes(user.role)) throw new ForbiddenException('Only admins can update general settings');
    return this.settingsService.updateSettings(user.agencyId, data);
  }

  // ==========================
  // BRANCHES
  // ==========================
  @Get('branches')
  getBranches(@CurrentUser() user: any) {
    if (!['admin', 'superadmin'].includes(user.role)) throw new ForbiddenException('Only admins can view branches');
    return this.settingsService.getBranches(user.agencyId);
  }

  @Post('branches')
  createBranch(@Body() data: CreateBranchDto, @CurrentUser() user: any) {
    if (!['admin', 'superadmin'].includes(user.role)) throw new ForbiddenException('Only admins can create branches');
    return this.settingsService.createBranch(user.agencyId, data);
  }

  @Patch('branches/:id')
  updateBranch(@Param('id') id: string, @Body() data: UpdateBranchDto, @CurrentUser() user: any) {
    if (!['admin', 'superadmin'].includes(user.role)) throw new ForbiddenException('Only admins can edit branches');
    return this.settingsService.updateBranch(user.agencyId, id, data);
  }

  @Delete('branches/:id')
  deleteBranch(@Param('id') id: string, @CurrentUser() user: any) {
    if (user.role === 'employee' && !user.isSystemAdmin) throw new ForbiddenException('غير مصرح لك بالحذف. الصلاحية لمدير النظام فقط.');
    if (!['admin', 'superadmin'].includes(user.role)) throw new ForbiddenException('Only admins can delete branches');
    return this.settingsService.deleteBranch(user.agencyId, id);
  }

  // ==========================
  // USERS (EMPLOYEES)
  // ==========================
  @Get('users')
  getUsers(@CurrentUser() user: any) {
    if (!['admin', 'superadmin'].includes(user.role)) throw new ForbiddenException('Only admins can view users');
    return this.settingsService.getUsers(user.agencyId);
  }

  @Post('users')
  createUser(@Body() data: CreateUserDto, @CurrentUser() user: any) {
    if (!['admin', 'superadmin'].includes(user.role)) throw new ForbiddenException('Only admins can create users');
    return this.settingsService.createUser(user.agencyId, data);
  }

  @Patch('users/:id')
  updateUser(@Param('id') id: string, @Body() data: UpdateUserDto, @CurrentUser() user: any) {
    if (!['admin', 'superadmin'].includes(user.role)) throw new ForbiddenException('Only admins can edit users');
    return this.settingsService.updateUser(user.agencyId, id, data, user.role);
  }

  @Delete('users/:id')
  deleteUser(@Param('id') id: string, @CurrentUser() user: any) {
    if (user.role === 'employee' && !user.isSystemAdmin) throw new ForbiddenException('غير مصرح لك بالحذف. الصلاحية لمدير النظام فقط.');
    if (!['admin', 'superadmin'].includes(user.role)) throw new ForbiddenException('Only admins can delete users');
    return this.settingsService.deleteUser(user.agencyId, id, user.role);
  }

  // ==========================
  // BILLING / INVOICES
  // ==========================
  @Get('invoices')
  getInvoices(@CurrentUser() user: any) {
    if (!['admin', 'superadmin'].includes(user.role)) throw new ForbiddenException('Only admins can view billing');
    return this.settingsService.getInvoices(user.agencyId);
  }

  @Post('invoices/:id/simulate-pay')
  simulatePayment(@Param('id') id: string, @CurrentUser() user: any) {
    if (!['admin', 'superadmin'].includes(user.role)) throw new ForbiddenException('Only admins can pay invoices');
    return this.settingsService.simulatePayment(user.agencyId, id);
  }
}

