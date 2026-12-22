import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post } from '@nestjs/common';
import { SystemAdminService } from './system-admin.service.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { SystemAdminOnly } from '../common/auth/access.decorators.js';
import type { AuthUser } from '../common/auth/auth-user.js';
import { AgencyPlanDto, AgencyStatusDto, AgencySubscriptionDto } from './dto/agency-admin.dto.js';

/** Platform administration. Everything except reading announcements and plans is platform-admin only. */
@Controller('system-admin')
export class SystemAdminController {
  constructor(private readonly systemAdminService: SystemAdminService) {}

  // --- Agencies ---

  @SystemAdminOnly()
  @Get('agencies')
  getAgencies() {
    return this.systemAdminService.getAllAgencies();
  }

  @SystemAdminOnly()
  @Patch('agencies/:id/status')
  setStatus(@Param('id') id: string, @Body() dto: AgencyStatusDto, @CurrentUser() user: AuthUser) {
    return this.systemAdminService.setAgencyStatus(id, dto.isActive, user.agencyId);
  }

  @SystemAdminOnly()
  @Patch('agencies/:id/plan')
  updatePlan(@Param('id') id: string, @Body() dto: AgencyPlanDto) {
    return this.systemAdminService.updateAgencyPlan(id, dto.plan);
  }

  @SystemAdminOnly()
  @Patch('agencies/:id/subscription')
  updateSubscription(@Param('id') id: string, @Body() dto: AgencySubscriptionDto) {
    return this.systemAdminService.updateAgencySubscription(id, dto.subscriptionEnd);
  }

  @SystemAdminOnly()
  @Post('agencies/:id/impersonate')
  impersonate(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.systemAdminService.impersonateAgency(id, user);
  }

  /** Two-step sign-in off for an agency admin locked out (phone and recovery codes lost). */
  @SystemAdminOnly()
  @Post('agencies/:id/admins/:userId/two-factor/reset')
  @HttpCode(HttpStatus.NO_CONTENT)
  resetAdminTwoFactor(@Param('id') id: string, @Param('userId') userId: string, @CurrentUser() user: AuthUser) {
    return this.systemAdminService.resetAdminTwoFactor(id, userId, user);
  }

  @SystemAdminOnly()
  @Delete('agencies/:id')
  deleteAgency(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.systemAdminService.deleteAgency(id, user.agencyId);
  }

  // --- Announcements, plans, invoices (placeholders: see the service) ---

  @Get('announcements')
  getAnnouncements(@CurrentUser() user: AuthUser) {
    // Agencies see active announcements; the platform admin sees all.
    return this.systemAdminService.getAnnouncements(!!user.isSystemAdmin);
  }

  @SystemAdminOnly()
  @Post('announcements')
  createAnnouncement(@Body() data: unknown) {
    return this.systemAdminService.createAnnouncement(data);
  }

  @SystemAdminOnly()
  @Patch('announcements/:id/status')
  toggleAnnouncementStatus(@Param('id') id: string, @Body('isActive') isActive: boolean) {
    return this.systemAdminService.toggleAnnouncement(id, isActive);
  }

  @SystemAdminOnly()
  @Delete('announcements/:id')
  deleteAnnouncement(@Param('id') id: string) {
    return this.systemAdminService.deleteAnnouncement(id);
  }

  @Get('plans')
  getPlans() {
    // Agency admins may read plans too (limits, upgrades).
    return this.systemAdminService.getPlans();
  }

  @SystemAdminOnly()
  @Patch('plans/:id')
  updateSubscriptionPlan(@Param('id') id: string, @Body() data: unknown) {
    return this.systemAdminService.updatePlanDetails(id, data);
  }

  @SystemAdminOnly()
  @Get('invoices')
  getInvoices() {
    return this.systemAdminService.getAllInvoices();
  }

  @SystemAdminOnly()
  @Post('invoices')
  issueInvoice(@Body() data: unknown) {
    return this.systemAdminService.issueInvoice(data);
  }

  @SystemAdminOnly()
  @Patch('invoices/:id/status')
  updateInvoiceStatus(@Param('id') id: string, @Body('status') status: unknown) {
    return this.systemAdminService.updateInvoiceStatus(id, status);
  }
}
