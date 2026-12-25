import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { Role } from '../common/auth/roles.js';
import type { AuthUser } from '../common/auth/auth-user.js';
import { AuthService } from '../auth/auth.service.js';
import { resetTwoFactor } from '../auth/two-factor/two-factor.service.js';
import { ActivityService } from '../activity/activity.service.js';
import { FilesService } from '../files/files.service.js';
import { say } from '../common/i18n/language.js';

/** Prisma error code for a foreign-key violation. */
const FOREIGN_KEY_VIOLATION = 'P2003';

@Injectable()
export class SystemAdminService {
  private readonly logger = new Logger(SystemAdminService.name);

  constructor(
    private prisma: PrismaService,
    // Sessions are issued exactly like a normal login (one signing configuration).
    private authService: AuthService,
    private activityService: ActivityService,
    private filesService: FilesService,
  ) {}

  // ---------------------------------------------------------------------------
  // Agencies

  getAllAgencies() {
    return this.prisma.agency.findMany({
      include: {
        settings: true,
        // Only what the page shows. Whole user rows used to be returned,
        // password hashes included.
        users: { where: { role: Role.Admin }, select: { id: true, name: true, email: true, twoFactorEnabledAt: true } },
        _count: { select: { users: true, generalBookings: true, customers: true, umrahPackages: true, financeTransactions: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async setAgencyStatus(agencyId: string, isActive: boolean, callerAgencyId: string) {
    await this.findAgencyOrThrow(agencyId);
    if (!isActive && agencyId === callerAgencyId) {
      throw new BadRequestException(say(
        'لا يمكن تعطيل وكالة مدير المنصة',
        'L’agence de l’administrateur de la plateforme ne peut pas être suspendue',
      ));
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

  /**
   * A one-hour session as the agency's oldest admin, so support can see what
   * they see. Recorded in that agency's activity log (visible to its admins)
   * and in the server log, and marked in the token (`impersonatedBy`).
   */
  async impersonateAgency(agencyId: string, platformAdmin: AuthUser) {
    const agency = await this.prisma.agency.findUnique({ where: { id: agencyId }, select: { isActive: true } });
    if (!agency) throw new NotFoundException(say('الوكالة غير موجودة', 'Agence introuvable'));
    // Its users are refused on every request, the support session would be too.
    if (!agency.isActive) throw new ConflictException(say(
      'الوكالة معلقة: أعد تفعيلها قبل الدخول إلى حسابها',
      'L’agence est suspendue : réactivez-la avant d’entrer dans son compte',
    ));

    const user = await this.prisma.user.findFirst({
      where: { agencyId, role: Role.Admin, isActive: true },
      orderBy: { createdAt: 'asc' },
    });
    if (!user) throw new NotFoundException(say('لا يوجد مدير نشط لهذه الوكالة', 'Cette agence n’a pas d’administrateur actif'));

    // Recorded before the token is issued: no unrecorded support session.
    await this.activityService.logAction(
      platformAdmin.userId,
      agencyId,
      null,
      'دخول الدعم الفني',
      () =>
        say(
          `دخل فريق دعم المنصة (${platformAdmin.email}) إلى حساب الوكالة بصفة ${user.name} لمدة ساعة`,
          `L’assistance de la plateforme (${platformAdmin.email}) est entrée dans le compte de l’agence en tant que ${user.name}, pour une heure`,
        ),
    );
    this.logger.log(`Impersonation: ${platformAdmin.email} -> agency ${agencyId} as user ${user.id}`);

    return this.authService.issueSession(user, { impersonatedBy: platformAdmin.userId, expiresIn: '1h' });
  }

  /**
   * Two-step sign-in off for an agency admin who lost both the phone and the
   * recovery codes, after the platform admin has checked who is calling (an
   * agency with another admin does it itself, from Staff). Logged in the
   * agency's activity and in the server log.
   */
  async resetAdminTwoFactor(agencyId: string, userId: string, platformAdmin: AuthUser) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, agencyId, role: Role.Admin },
      select: { id: true, name: true, twoFactorEnabledAt: true },
    });
    if (!user) throw new NotFoundException(say('مدير الوكالة غير موجود', 'Administrateur de l’agence introuvable'));
    if (!user.twoFactorEnabledAt) throw new ConflictException(say(
      'التحقق بخطوتين غير مفعّل لهذا الحساب',
      'La validation en deux étapes n’est pas activée pour ce compte',
    ));

    await resetTwoFactor(this.prisma, user.id);
    await this.activityService.logAction(platformAdmin.userId, agencyId, null, 'إيقاف التحقق بخطوتين', () =>
      say(
        `أوقف فريق دعم المنصة (${platformAdmin.email}) التحقق بخطوتين لحساب ${user.name}`,
        `L’assistance de la plateforme (${platformAdmin.email}) a désactivé la validation en deux étapes du compte de ${user.name}`,
      ),
    );
    this.logger.log(`Two-step sign-in reset: ${platformAdmin.email} -> user ${user.id} of agency ${agencyId}`);
  }

  /**
   * Deletes an agency that never recorded any money and, through the database
   * cascades, all of its data, in one statement. Once it has a money journal it
   * can only be suspended: those records must stay (decided 2026-12-20).
   */
  async deleteAgency(agencyId: string, callerAgencyId: string) {
    await this.findAgencyOrThrow(agencyId);
    if (agencyId === callerAgencyId) throw new BadRequestException(say(
      'لا يمكن حذف وكالة مدير المنصة',
      'L’agence de l’administrateur de la plateforme ne peut pas être supprimée',
    ));
    if ((await this.prisma.financeTransaction.count({ where: { agencyId } })) > 0) {
      throw new ConflictException(say(
        'للوكالة حركات مالية يجب أن تبقى محفوظة: أوقفها بدل حذفها',
        'Cette agence a des opérations financières, qui doivent être conservées : suspendez-la au lieu de la supprimer',
      ));
    }
    try {
      const deleted = await this.prisma.agency.delete({ where: { id: agencyId } });
      // The StoredFile rows went with the cascade; now the bytes on disk.
      await this.filesService.removeAgencyFiles(agencyId);
      return deleted;
    } catch (error) {
      // Subscription invoices reference the agency without a cascade: billing
      // records are not deleted silently.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === FOREIGN_KEY_VIOLATION) {
        throw new ConflictException(say(
          'لا يمكن حذف وكالة لديها فواتير اشتراك مسجلة',
          'Une agence qui a des factures d’abonnement ne peut pas être supprimée',
        ));
      }
      throw error;
    }
  }

  private async findAgencyOrThrow(agencyId: string) {
    const agency = await this.prisma.agency.findUnique({ where: { id: agencyId }, select: { id: true } });
    if (!agency) throw new NotFoundException(say('الوكالة غير موجودة', 'Agence introuvable'));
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
