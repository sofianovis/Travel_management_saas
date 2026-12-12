import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service.js';
import { Role } from '../common/auth/roles.js';

/** Prisma error code for a foreign-key violation. */
const FOREIGN_KEY_VIOLATION = 'P2003';

@Injectable()
export class SystemAdminService {
  constructor(
    private prisma: PrismaService,
    // Same JwtService as AuthModule: one secret, one signing configuration.
    private jwtService: JwtService,
  ) {}

  // ---------------------------------------------------------------------------
  // Agencies

  getAllAgencies() {
    return this.prisma.agency.findMany({
      include: {
        settings: true,
        // Only what the page shows. Whole user rows used to be returned,
        // password hashes included.
        users: { where: { role: Role.Admin }, select: { id: true, name: true, email: true } },
        _count: { select: { users: true, generalBookings: true, customers: true, umrahPackages: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async setAgencyStatus(agencyId: string, isActive: boolean, callerAgencyId: string) {
    await this.findAgencyOrThrow(agencyId);
    if (!isActive && agencyId === callerAgencyId) {
      throw new BadRequestException('لا يمكن تعطيل وكالة مدير المنصة');
    }
    // TODO(roadmap step 6): sign-in and every request must refuse inactive agencies.
    return this.prisma.agency.update({ where: { id: agencyId }, data: { isActive } });
  }

  async updateAgencyPlan(agencyId: string, plan: string) {
    await this.findAgencyOrThrow(agencyId);
    return this.prisma.agency.update({ where: { id: agencyId }, data: { plan } });
  }

  async updateAgencySubscription(agencyId: string, subscriptionEnd: string | null) {
    await this.findAgencyOrThrow(agencyId);
    return this.prisma.agency.update({
      where: { id: agencyId },
      // Validated YYYY-MM-DD (stored as midnight UTC, as before); any string
      // used to reach `new Date()`, and an invalid one failed with a 500.
      data: { subscriptionEnd: subscriptionEnd ? new Date(subscriptionEnd) : null },
    });
  }

  /** A short-lived token for the agency's first admin, so support can see what they see. */
  async impersonateAgency(agencyId: string) {
    await this.findAgencyOrThrow(agencyId);
    const user = await this.prisma.user.findFirst({
      where: { agencyId, role: Role.Admin },
      orderBy: { createdAt: 'asc' },
    });
    if (!user) throw new NotFoundException('لا يوجد مدير لهذه الوكالة');

    // TODO(roadmap step 6): record impersonations in an audit log.
    const payload = { email: user.email, sub: user.id, role: user.role, agencyId: user.agencyId, branchId: user.branchId };
    return {
      access_token: this.jwtService.sign(payload, { expiresIn: '1h' }),
      user: { id: user.id, name: user.name, email: user.email, role: user.role, agencyId: user.agencyId, branchId: user.branchId },
    };
  }

  /**
   * Deletes an agency and, through the database cascades, all of its data.
   * One statement, so it cannot stop half-way as the former table-by-table
   * deletes could.
   */
  async deleteAgency(agencyId: string, callerAgencyId: string) {
    await this.findAgencyOrThrow(agencyId);
    if (agencyId === callerAgencyId) throw new BadRequestException('لا يمكن حذف وكالة مدير المنصة');
    try {
      return await this.prisma.agency.delete({ where: { id: agencyId } });
    } catch (error) {
      // Subscription invoices reference the agency without a cascade: billing
      // records are not deleted silently.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === FOREIGN_KEY_VIOLATION) {
        throw new ConflictException('لا يمكن حذف وكالة لديها فواتير اشتراك مسجلة');
      }
      throw error;
    }
  }

  private async findAgencyOrThrow(agencyId: string) {
    const agency = await this.prisma.agency.findUnique({ where: { id: agencyId }, select: { id: true } });
    if (!agency) throw new NotFoundException('الوكالة غير موجودة');
  }

  // ---------------------------------------------------------------------------
  // Announcements, plans and invoices
  //
  // TODO(decision pending): the database has SystemAnnouncement,
  // SubscriptionPlan and SubscriptionInvoice tables (with rows), created
  // outside Prisma by the previous development pass. They are not in the
  // Prisma schema, so these endpoints are placeholders that store and
  // return nothing.

  createAnnouncement(_data: unknown) {
    return {};
  }

  getAnnouncements(_isSystemAdmin: boolean) {
    return [];
  }

  toggleAnnouncement(_id: string, _isActive: boolean) {
    return {};
  }

  deleteAnnouncement(_id: string) {
    return {};
  }

  getPlans() {
    return [];
  }

  updatePlanDetails(_id: string, _data: unknown) {
    return {};
  }

  issueInvoice(_data: unknown) {
    return {};
  }

  getAllInvoices() {
    return [];
  }

  updateInvoiceStatus(_id: string, _status: unknown) {
    return {};
  }
}
