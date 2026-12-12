import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { JwtService } from '@nestjs/jwt';

@Injectable()
export class SystemAdminService {
  constructor(
    private prisma: PrismaService,
    // Same JwtService as AuthModule: one secret, one signing configuration.
    private jwtService: JwtService,
  ) {}

  async getAllAgencies() {
    return this.prisma.agency.findMany({
      include: {
        settings: true,
        users: { where: { role: 'admin' } },
        _count: {
          select: {
            users: true,
            generalBookings: true,
            customers: true,
            umrahPackages: true
          }
        }
      },
      orderBy: { createdAt: 'desc' }
    });
  }

  async toggleAgencyStatus(agencyId: string, isActive: boolean) {
    return this.prisma.agency.update({
      where: { id: agencyId },
      data: { isActive }
    });
  }

  async updateAgencyPlan(agencyId: string, plan: string) {
    return this.prisma.agency.update({
      where: { id: agencyId },
      data: { plan }
    });
  }

  async updateAgencySubscription(agencyId: string, subscriptionEnd: string) {
    return this.prisma.agency.update({
      where: { id: agencyId },
      data: { subscriptionEnd: subscriptionEnd ? new Date(subscriptionEnd) : null }
    });
  }

  async impersonateAgency(agencyId: string) {
    // Find the superadmin of this agency
    const user = await this.prisma.user.findFirst({
      where: { agencyId, role: 'admin' }
    });

    if (!user) {
      throw new NotFoundException('لا يوجد مدير لهذه الوكالة (Superadmin not found).');
    }

    const payload = { 
      email: user.email, 
      sub: user.id, 
      role: user.role, 
      
      agencyId: user.agencyId,
      branchId: user.branchId
    };

    // Impersonation tokens stay short-lived regardless of the default lifetime.
    const token = this.jwtService.sign(payload, { expiresIn: '1h' });

    return {
      access_token: token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        
        agencyId: user.agencyId,
        branchId: user.branchId
      }
    };
  }

  async deleteAgency(agencyId: string) {
    // Delete branch, users, settings, etc manually because Prisma schema may not have onDelete: Cascade for everything
    await this.prisma.user.deleteMany({ where: { agencyId } });
    await this.prisma.branch.deleteMany({ where: { agencyId } });
    await this.prisma.agencySettings.deleteMany({ where: { agencyId } });
    await this.prisma.financeTransaction.deleteMany({ where: { agencyId } });
    await this.prisma.generalBooking.deleteMany({ where: { agencyId } });
    await this.prisma.customer.deleteMany({ where: { agencyId } });
    await this.prisma.umrahPackage.deleteMany({ where: { agencyId } });

    return this.prisma.agency.delete({
      where: { id: agencyId }
    });
  }

  // Announcements
  async createAnnouncement(data: { title: string, content: string, type?: string }) {
    return {};
  }

  async getAnnouncements(isAdmin: boolean) {
    if (isAdmin) {
      return [];
    } else {
      return [];
    }
  }

  async toggleAnnouncement(id: string, isActive: boolean) {
    return {};
  }

  async deleteAnnouncement(id: string) {
    return {};
  }

  // Subscription Plans
  async getPlans() {
    return [];
  }

  async updatePlanDetails(id: string, data: any) {
    return {};
  }

  // Invoices
  async issueInvoice(agencyId: string, amount: number, planName: string, dueDate: Date) {
    return {};
  }

  async getAllInvoices() {
    return [];
  }

  async updateInvoiceStatus(id: string, status: string) {
    return {};
  }
}
