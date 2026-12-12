import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { SystemAdminService } from './system-admin.service.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { assertSystemAdmin } from '../common/auth/roles.js';
import { AgencyPlanDto, AgencyStatusDto, AgencySubscriptionDto } from './dto/agency-admin.dto.js';

/** Platform administration. Everything except reading announcements and plans is platform-admin only. */
@Controller('system-admin')
@UseGuards(JwtAuthGuard)
export class SystemAdminController {
  constructor(private readonly systemAdminService: SystemAdminService) {}

  // --- Agencies ---

  @Get('agencies')
  getAgencies(@CurrentUser() user: any) {
    assertSystemAdmin(user);
    return this.systemAdminService.getAllAgencies();
  }

  @Patch('agencies/:id/status')
  setStatus(@Param('id') id: string, @Body() dto: AgencyStatusDto, @CurrentUser() user: any) {
    assertSystemAdmin(user);
    return this.systemAdminService.setAgencyStatus(id, dto.isActive, user.agencyId);
  }

  @Patch('agencies/:id/plan')
  updatePlan(@Param('id') id: string, @Body() dto: AgencyPlanDto, @CurrentUser() user: any) {
    assertSystemAdmin(user);
    return this.systemAdminService.updateAgencyPlan(id, dto.plan);
  }

  @Patch('agencies/:id/subscription')
  updateSubscription(@Param('id') id: string, @Body() dto: AgencySubscriptionDto, @CurrentUser() user: any) {
    assertSystemAdmin(user);
    return this.systemAdminService.updateAgencySubscription(id, dto.subscriptionEnd);
  }

  @Post('agencies/:id/impersonate')
  impersonate(@Param('id') id: string, @CurrentUser() user: any) {
    assertSystemAdmin(user);
    return this.systemAdminService.impersonateAgency(id);
  }

  @Delete('agencies/:id')
  deleteAgency(@Param('id') id: string, @CurrentUser() user: any) {
    assertSystemAdmin(user);
    return this.systemAdminService.deleteAgency(id, user.agencyId);
  }

  // --- Announcements, plans, invoices (placeholders: see the service) ---

  @Get('announcements')
  getAnnouncements(@CurrentUser() user: any) {
    // Agencies see active announcements; the platform admin sees all.
    return this.systemAdminService.getAnnouncements(!!user.isSystemAdmin);
  }

  @Post('announcements')
  createAnnouncement(@Body() data: unknown, @CurrentUser() user: any) {
    assertSystemAdmin(user);
    return this.systemAdminService.createAnnouncement(data);
  }

  @Patch('announcements/:id/status')
  toggleAnnouncementStatus(@Param('id') id: string, @Body('isActive') isActive: boolean, @CurrentUser() user: any) {
    assertSystemAdmin(user);
    return this.systemAdminService.toggleAnnouncement(id, isActive);
  }

  @Delete('announcements/:id')
  deleteAnnouncement(@Param('id') id: string, @CurrentUser() user: any) {
    assertSystemAdmin(user);
    return this.systemAdminService.deleteAnnouncement(id);
  }

  @Get('plans')
  getPlans() {
    // Agency admins may read plans too (limits, upgrades).
    return this.systemAdminService.getPlans();
  }

  @Patch('plans/:id')
  updateSubscriptionPlan(@Param('id') id: string, @Body() data: unknown, @CurrentUser() user: any) {
    assertSystemAdmin(user);
    return this.systemAdminService.updatePlanDetails(id, data);
  }

  @Get('invoices')
  getInvoices(@CurrentUser() user: any) {
    assertSystemAdmin(user);
    return this.systemAdminService.getAllInvoices();
  }

  @Post('invoices')
  issueInvoice(@Body() data: unknown, @CurrentUser() user: any) {
    assertSystemAdmin(user);
    return this.systemAdminService.issueInvoice(data);
  }

  @Patch('invoices/:id/status')
  updateInvoiceStatus(@Param('id') id: string, @Body('status') status: unknown, @CurrentUser() user: any) {
    assertSystemAdmin(user);
    return this.systemAdminService.updateInvoiceStatus(id, status);
  }
}
