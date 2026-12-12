import { Controller, Get, Patch, Post, Delete, Param, Body, UseGuards, ForbiddenException } from '@nestjs/common';
import { SystemAdminService } from './system-admin.service.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';

@Controller('system-admin')
@UseGuards(JwtAuthGuard)
export class SystemAdminController {
  constructor(private readonly systemAdminService: SystemAdminService) {}

  @Get('agencies')
  async getAgencies(@CurrentUser() user: any) {
    if (!user.isSystemAdmin) throw new ForbiddenException('Only System Admins can access this.');
    return this.systemAdminService.getAllAgencies();
  }

  @Patch('agencies/:id/status')
  async toggleStatus(@Param('id') id: string, @Body('isActive') isActive: boolean, @CurrentUser() user: any) {
    if (!user.isSystemAdmin) throw new ForbiddenException('Only System Admins can access this.');
    return this.systemAdminService.toggleAgencyStatus(id, isActive);
  }

  @Patch('agencies/:id/plan')
  async updatePlan(@Param('id') id: string, @Body('plan') plan: string, @CurrentUser() user: any) {
    if (!user.isSystemAdmin) throw new ForbiddenException('Only System Admins can access this.');
    return this.systemAdminService.updateAgencyPlan(id, plan);
  }

  @Patch('agencies/:id/subscription')
  async updateSubscription(@Param('id') id: string, @Body('subscriptionEnd') subscriptionEnd: string, @CurrentUser() user: any) {
    if (!user.isSystemAdmin) throw new ForbiddenException('Only System Admins can access this.');
    return this.systemAdminService.updateAgencySubscription(id, subscriptionEnd);
  }

  @Post('agencies/:id/impersonate')
  async impersonate(@Param('id') id: string, @CurrentUser() user: any) {
    if (!user.isSystemAdmin) throw new ForbiddenException('Only System Admins can access this.');
    return this.systemAdminService.impersonateAgency(id);
  }

  @Delete('agencies/:id')
  async deleteAgency(@Param('id') id: string, @CurrentUser() user: any) {
    if (user.role === 'employee' && !user.isSystemAdmin) throw new ForbiddenException('غير مصرح لك بالحذف. الصلاحية لمدير النظام فقط.');
    if (!user.isSystemAdmin) throw new ForbiddenException('Only System Admins can access this.');
    return this.systemAdminService.deleteAgency(id);
  }

  // Announcements Endpoints
  @Get('announcements')
  async getAnnouncements(@CurrentUser() user: any) {
    // If not system admin, they can only see active ones
    return this.systemAdminService.getAnnouncements(user.isSystemAdmin);
  }

  @Post('announcements')
  async createAnnouncement(@Body() data: any, @CurrentUser() user: any) {
    if (!user.isSystemAdmin) throw new ForbiddenException('Only System Admins can do this.');
    return this.systemAdminService.createAnnouncement(data);
  }

  @Patch('announcements/:id/status')
  async toggleAnnouncementStatus(@Param('id') id: string, @Body('isActive') isActive: boolean, @CurrentUser() user: any) {
    if (!user.isSystemAdmin) throw new ForbiddenException('Only System Admins can do this.');
    return this.systemAdminService.toggleAnnouncement(id, isActive);
  }

  @Delete('announcements/:id')
  async deleteAnnouncement(@Param('id') id: string, @CurrentUser() user: any) {
    if (user.role === 'employee' && !user.isSystemAdmin) throw new ForbiddenException('غير مصرح لك بالحذف. الصلاحية لمدير النظام فقط.');
    if (!user.isSystemAdmin) throw new ForbiddenException('Only System Admins can do this.');
    return this.systemAdminService.deleteAnnouncement(id);
  }

  // Subscription Plans
  @Get('plans')
  async getPlans(@CurrentUser() user: any) {
    // Both system admin and normal admins can see plans (to know their limits or upgrade)
    return this.systemAdminService.getPlans();
  }

  @Patch('plans/:id')
  async updateSubscriptionPlan(@Param('id') id: string, @Body() data: any, @CurrentUser() user: any) {
    if (!user.isSystemAdmin) throw new ForbiddenException('Only System Admins can do this.');
    return this.systemAdminService.updatePlanDetails(id, data);
  }

  // Invoices
  @Get('invoices')
  async getInvoices(@CurrentUser() user: any) {
    if (!user.isSystemAdmin) throw new ForbiddenException('Only System Admins can do this.');
    return this.systemAdminService.getAllInvoices();
  }

  @Post('invoices')
  async issueInvoice(@Body() data: { agencyId: string, amount: number, planName: string, dueDate: string }, @CurrentUser() user: any) {
    if (!user.isSystemAdmin) throw new ForbiddenException('Only System Admins can do this.');
    return this.systemAdminService.issueInvoice(data.agencyId, data.amount, data.planName, new Date(data.dueDate));
  }

  @Patch('invoices/:id/status')
  async updateInvoiceStatus(@Param('id') id: string, @Body('status') status: string, @CurrentUser() user: any) {
    if (!user.isSystemAdmin) throw new ForbiddenException('Only System Admins can do this.');
    return this.systemAdminService.updateInvoiceStatus(id, status);
  }
}
