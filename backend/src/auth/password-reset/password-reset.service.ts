import { BadRequestException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'node:crypto';
import { PrismaService } from '../../prisma/prisma.service.js';
import { MailService } from '../../mail/mail.service.js';
import { ActivityService } from '../../activity/activity.service.js';
import { currentLanguage, later, type Language } from '../../common/i18n/language.js';
import { revokeUserSessions } from '../refresh-tokens.service.js';
import { BCRYPT_COST } from '../auth.service.js';
import { LINK_MINUTES, passwordChangedEmail, resetLinkEmail, type Recipient } from './reset-emails.js';

export const RESET_UNAVAILABLE = later(
  'إعادة تعيين كلمة المرور بالبريد الإلكتروني غير متاحة بعد. اطلب من مدير وكالتك إعادة تعيينها من صفحة الإعدادات.',
  'La réinitialisation par e-mail n’est pas encore disponible. Demandez à l’administrateur de votre agence de réinitialiser votre mot de passe depuis la page Paramètres.',
);
export const RESET_LINK_INVALID = later(
  'هذا الرابط لم يعد صالحاً: انتهت مدته أو استُعمل من قبل. اطلب رابطاً جديداً.',
  'Ce lien n’est plus valable : il a expiré ou a déjà servi. Demandez-en un nouveau.',
);

/** Only the SHA-256 of a link's secret is stored: a database leak gives no usable link. */
const hashOf = (token: string) => createHash('sha256').update(token).digest('hex');

/** The account's own language, else the one the request was made in. */
const languageOf = (saved: string | null, fallback: Language): Language => (saved === 'fr' || saved === 'ar' ? saved : fallback);

/**
 * "Forgot password?" (phase 1, piece 6): a link by email, valid 30 minutes,
 * once. For every account, the platform admin included; two-step sign-in,
 * when on, is still asked at the next sign-in.
 *
 * - The answer to a request is the same, and as fast, whether the address
 *   has an account or not: the work and the email happen after it.
 * - A new request replaces the account's earlier link.
 * - Using a link ends every sign-in of the account, is logged, and sends a
 *   notice to the same address.
 */
@Injectable()
export class PasswordResetService {
  private readonly logger = new Logger(PasswordResetService.name);

  constructor(
    private prisma: PrismaService,
    private mail: MailService,
    private activity: ActivityService,
  ) {}

  /** Off in production until an email service is set up (SMTP_URL). */
  get available(): boolean {
    return this.mail.enabled;
  }

  /** Asks for a link. Returns at once; never says whether the address has an account. */
  request(email: string): void {
    if (!this.available) throw new ServiceUnavailableException(RESET_UNAVAILABLE());
    const language = currentLanguage();
    void this.sendLink(email, language).catch((err: unknown) => this.logger.error(`Password reset email failed: ${String(err)}`));
  }

  /** Sets the new password with a link's secret. */
  async confirm(token: string, password: string): Promise<void> {
    const now = new Date();
    const link = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash: hashOf(token) },
      select: {
        id: true,
        usedAt: true,
        expiresAt: true,
        user: { select: { id: true, agencyId: true, branchId: true, email: true, name: true, language: true, isActive: true } },
      },
    });
    if (!link || link.usedAt || link.expiresAt <= now || !link.user.isActive) throw new BadRequestException(RESET_LINK_INVALID());

    // Once: of two clicks (or two tabs) at the same moment, one only finds it unused.
    const claimed = await this.prisma.passwordResetToken.updateMany({ where: { id: link.id, usedAt: null }, data: { usedAt: now } });
    if (claimed.count !== 1) throw new BadRequestException(RESET_LINK_INVALID());

    const { user } = link;
    await this.prisma.user.update({ where: { id: user.id }, data: { password: await bcrypt.hash(password, BCRYPT_COST) } });
    await this.prisma.passwordResetToken.deleteMany({ where: { userId: user.id } });
    // Whoever knew the old password, or holds an open session, is out.
    await revokeUserSessions(this.prisma, user.id);
    this.activity.record(
      { userId: user.id, agencyId: user.agencyId, branchId: user.branchId },
      'إعادة تعيين كلمة المرور',
      later('غيّر كلمة مرور حسابه برابط البريد الإلكتروني', 'A changé le mot de passe de son compte avec le lien reçu par e-mail'),
    );

    const to: Recipient = { email: user.email, name: user.name, language: languageOf(user.language, currentLanguage()) };
    void this.mail.send(passwordChangedEmail(to, now)).catch((err: unknown) => this.logger.error(`Password changed notice failed: ${String(err)}`));
  }

  /** The background part of a request. Nothing is said to the requester, whatever happens. */
  private async sendLink(email: string, requestLanguage: Language): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true, email: true, name: true, language: true, isActive: true },
    });
    // No account, or a deactivated one: no email, and the same answer was given.
    if (!user?.isActive) return;

    const token = randomBytes(32).toString('base64url');
    await this.prisma.$transaction([
      // One link at a time: a new request makes the earlier one useless.
      this.prisma.passwordResetToken.deleteMany({ where: { userId: user.id } }),
      this.prisma.passwordResetToken.create({
        data: { userId: user.id, tokenHash: hashOf(token), expiresAt: new Date(Date.now() + LINK_MINUTES * 60_000) },
      }),
    ]);
    // After "#": browsers never send that part, so the secret stays out of server and proxy logs.
    const link = `${this.mail.appUrl}/reset-password#${token}`;
    await this.mail.send(resetLinkEmail({ email: user.email, name: user.name, language: languageOf(user.language, requestLanguage) }, link));
    this.logger.log(`Password reset link sent to user ${user.id}`);
  }
}
