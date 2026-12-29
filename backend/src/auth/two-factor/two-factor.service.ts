import { BadRequestException, ConflictException, ForbiddenException, Injectable } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { ActivityService } from '../../activity/activity.service.js';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { Role } from '../../common/auth/roles.js';
import { later, say } from '../../common/i18n/language.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { RefreshTokensService, revokeUserSessions } from '../refresh-tokens.service.js';
import { openSecret, sealSecret, twoFactorKey } from './keys.js';
import { hashRecoveryCode, newRecoveryCodes, normalizeRecoveryCode } from './recovery-codes.js';
import { base32Encode, matchTotp, newTotpSecret, otpauthUri } from './totp.js';

/** A wrong code, whichever kind; 400 everywhere (a 401 would read as an ended session). */
export const WRONG_CODE = later(
  'الرمز غير صحيح أو انتهت صلاحيته. أدخل الرمز الظاهر الآن في التطبيق، أو أحد رموز الاسترجاع.',
  'Code incorrect ou expiré. Saisissez le code affiché maintenant dans l’application, ou un code de secours.',
);
const ALREADY_ON = later('التحقق بخطوتين مفعّل بالفعل', 'La validation en deux étapes est déjà activée');
const NOT_ON = later('التحقق بخطوتين غير مفعّل', 'La validation en deux étapes n’est pas activée');
const NOT_STARTED = later('ابدأ الإعداد من جديد: امسح الرمز ثم أدخل أول رمز يظهر', 'Recommencez : scannez le QR code, puis saisissez le premier code affiché');
const WRONG_PASSWORD = later('كلمة المرور غير صحيحة', 'Mot de passe incorrect');

/** How a code was accepted. */
export type CodeKind = 'app' | 'recovery';

/** What the phone app needs: the QR code's content, and the secret to type when the camera cannot be used. */
export interface TwoFactorSetup {
  secret: string;
  uri: string;
}

/** Ends two-step sign-in for an account (secret, last step, recovery codes). */
function clearTwoFactor(prisma: PrismaService, userId: string) {
  return prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { twoFactorSecret: null, twoFactorEnabledAt: null, twoFactorLastStep: null } }),
    prisma.recoveryCode.deleteMany({ where: { userId } }),
  ]);
}

/**
 * Turned off by someone else, for a lost phone: an admin of the agency
 * (Staff), the platform admin, or the server command. The person signs in
 * with the password alone and can set it up again; their open sign-ins end,
 * in case the lost phone had one.
 */
export async function resetTwoFactor(prisma: PrismaService, userId: string): Promise<void> {
  await clearTwoFactor(prisma, userId);
  await revokeUserSessions(prisma, userId);
}

/**
 * Two-step sign-in (phase 1, piece 7): after the password, a 6-digit code
 * from a phone app (no SMS, so no cost). Optional, except for the platform
 * admin (AuthService.login). Recovery codes stand in for a lost phone.
 */
@Injectable()
export class TwoFactorService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly refreshTokens: RefreshTokensService,
    private readonly activity: ActivityService,
  ) {}

  /** What the account page shows. */
  async status(caller: AuthUser) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: caller.userId },
      select: { twoFactorEnabledAt: true, _count: { select: { recoveryCodes: true } } },
    });
    return {
      enabled: user.twoFactorEnabledAt !== null,
      enabledAt: user.twoFactorEnabledAt,
      recoveryCodesLeft: user._count.recoveryCodes,
      required: caller.role === Role.SuperAdmin,
    };
  }

  /**
   * Signed in, step 1: the password again, because a session left open on
   * a shared computer must not be enough to tie someone else's phone to the
   * account (the owner would be locked out).
   */
  async startSignedIn(caller: AuthUser, password: string): Promise<TwoFactorSetup> {
    refuseSupport(caller);
    await this.checkPassword(caller.userId, password);
    return this.start(caller.userId);
  }

  /** A new secret, waiting for its first code. Starting again replaces it. */
  async start(userId: string): Promise<TwoFactorSetup> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true, twoFactorEnabledAt: true } });
    if (user.twoFactorEnabledAt) throw new ConflictException(ALREADY_ON());
    const secret = newTotpSecret();
    await this.prisma.user.update({
      where: { id: userId },
      data: { twoFactorSecret: sealSecret(secret, twoFactorKey('secret')), twoFactorLastStep: null },
    });
    const text = base32Encode(secret);
    return { secret: text, uri: otpauthUri(text, user.email) };
  }

  /** Step 2: the first code proves the phone holds the secret. Returns the recovery codes, shown once. */
  async enable(userId: string, code: string): Promise<string[]> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { twoFactorSecret: true, twoFactorEnabledAt: true } });
    if (user.twoFactorEnabledAt) throw new ConflictException(ALREADY_ON());
    if (!user.twoFactorSecret) throw new BadRequestException(NOT_STARTED());
    const step = matchTotp(openSecret(user.twoFactorSecret, twoFactorKey('secret')), code.replace(/\s/g, ''), new Date());
    if (step === null) throw new BadRequestException(WRONG_CODE());

    const codes = newRecoveryCodes();
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: userId }, data: { twoFactorEnabledAt: new Date(), twoFactorLastStep: step } }),
      ...this.replaceRecoveryCodes(userId, codes),
    ]);
    return codes;
  }

  /** Signed in, step 2. The other devices are signed out: from now on they need a code. */
  async enableSignedIn(caller: AuthUser, code: string, refreshToken: string | undefined) {
    refuseSupport(caller);
    const recoveryCodes = await this.enable(caller.userId, code);
    await this.refreshTokens.revokeOthers(caller.userId, refreshToken);
    this.activity.record(caller, 'تفعيل التحقق بخطوتين', later('فعّل التحقق بخطوتين لحسابه', 'A activé la validation en deux étapes de son compte'));
    return { recoveryCodes };
  }

  /** Turned off by the person: the password and a code, so neither a stolen password nor an open session is enough. */
  async disable(caller: AuthUser, password: string, code: string): Promise<void> {
    refuseSupport(caller);
    await this.checkPassword(caller.userId, password);
    if (!(await this.check(caller.userId, code))) throw new BadRequestException(WRONG_CODE());
    await clearTwoFactor(this.prisma, caller.userId);
    this.activity.record(caller, 'إيقاف التحقق بخطوتين', later('أوقف التحقق بخطوتين لحسابه', 'A désactivé la validation en deux étapes de son compte'));
  }

  /** Ten new recovery codes; the old ones stop working. */
  async renewRecoveryCodes(caller: AuthUser, code: string) {
    refuseSupport(caller);
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: caller.userId }, select: { twoFactorEnabledAt: true } });
    if (!user.twoFactorEnabledAt) throw new ConflictException(NOT_ON());
    if (!(await this.check(caller.userId, code))) throw new BadRequestException(WRONG_CODE());
    const recoveryCodes = newRecoveryCodes();
    await this.prisma.$transaction(this.replaceRecoveryCodes(caller.userId, recoveryCodes));
    this.activity.record(caller, 'رموز استرجاع جديدة', later('أنشأ رموز استرجاع جديدة للتحقق بخطوتين', 'A créé de nouveaux codes de secours'));
    return { recoveryCodes };
  }

  /**
   * Checks a code at sign-in or before a change: a code from the app, which
   * works once (each 30-second step is accepted once, atomically, so the same
   * code sent twice at the same moment passes once), or a recovery code,
   * deleted when used. Null when two-step sign-in is off or the code is wrong.
   */
  async check(userId: string, code: string): Promise<CodeKind | null> {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { twoFactorSecret: true, twoFactorEnabledAt: true } });
    if (!user?.twoFactorEnabledAt || !user.twoFactorSecret) return null;

    const digits = code.replace(/\s/g, '');
    if (/^\d{6}$/.test(digits)) {
      const step = matchTotp(openSecret(user.twoFactorSecret, twoFactorKey('secret')), digits, new Date());
      if (step === null) return null;
      const { count } = await this.prisma.user.updateMany({
        where: { id: userId, OR: [{ twoFactorLastStep: null }, { twoFactorLastStep: { lt: step } }] },
        data: { twoFactorLastStep: step },
      });
      return count === 1 ? 'app' : null;
    }

    const normalized = normalizeRecoveryCode(code);
    if (!normalized) return null;
    const { count } = await this.prisma.recoveryCode.deleteMany({
      where: { userId, codeHash: hashRecoveryCode(normalized, twoFactorKey('recovery')) },
    });
    return count === 1 ? 'recovery' : null;
  }

  /** Recovery codes still unused (said after signing in with one). */
  recoveryCodesLeft(userId: string): Promise<number> {
    return this.prisma.recoveryCode.count({ where: { userId } });
  }

  private replaceRecoveryCodes(userId: string, codes: string[]) {
    const key = twoFactorKey('recovery');
    return [
      this.prisma.recoveryCode.deleteMany({ where: { userId } }),
      this.prisma.recoveryCode.createMany({
        data: codes.map((code) => ({ userId, codeHash: hashRecoveryCode(normalizeRecoveryCode(code)!, key) })),
      }),
    ];
  }

  /** 400, not 401: the frontend takes a 401 as an ended session. */
  private async checkPassword(userId: string, password: string): Promise<void> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { password: true } });
    if (!(await bcrypt.compare(password, user.password))) throw new BadRequestException(WRONG_PASSWORD());
  }
}

/** Support acting as someone must not change how that person signs in. */
function refuseSupport(caller: AuthUser): void {
  if (caller.impersonatedBy) throw new ForbiddenException(say(
    'لا يمكن تغيير التحقق بخطوتين أثناء جلسة الدعم الفني',
    'La validation en deux étapes ne peut pas être changée pendant une session d’assistance',
  ));
}
