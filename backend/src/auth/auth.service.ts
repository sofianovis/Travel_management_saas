import { BadRequestException, ForbiddenException, Injectable, OnModuleInit, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service.js';
import type { LanguageDto } from './dto/language.dto.js';
import { RegisterDto } from './dto/register.dto.js';
import { isAgencyAdmin, Role } from '../common/auth/roles.js';
import { effectiveRights } from '../common/auth/rights.js';
import type { Prisma } from '@prisma/client';
import { AGENCY_SUSPENDED, JwtPayload } from './jwt.strategy.js';
import type { AuthUser } from '../common/auth/auth-user.js';
import { ActivityService } from '../activity/activity.service.js';
import { IssuedRefreshToken, RefreshTokensService, SESSION_ENDED } from './refresh-tokens.service.js';
import { later, say } from '../common/i18n/language.js';
import { twoFactorKey } from './two-factor/keys.js';
import { TwoFactorService, WRONG_CODE } from './two-factor/two-factor.service.js';

/** What sign-in returns: the JSON body, plus a refresh token the controller puts in a cookie. */
export interface StartedSession {
  body: ReturnType<AuthService['issueSession']> & {
    /** Signed in with a recovery code: how many are left. */
    recoveryCodesLeft?: number;
    /** Two-step sign-in was just set up: the recovery codes, shown once. */
    recoveryCodes?: string[];
  };
  refresh?: IssuedRefreshToken;
}

/**
 * Sign-in stopped after the right password: a code from the phone app is
 * needed ("code"), or the platform admin must set up two-step sign-in first
 * ("setup"). The ticket carries the sign-in to that step: no cookie yet.
 */
export interface SignInStep {
  body: { twoFactor: 'code' | 'setup'; ticket: string };
  refresh?: undefined;
}

interface TicketClaims {
  sub: string;
  step: SignInStep['body']['twoFactor'];
}

/** Long enough to open the phone app, short enough to be useless if copied. */
const TICKET_LIFETIME = '5m';
const TICKET_EXPIRED = later(
  'انتهت مهلة تسجيل الدخول. أدخل كلمة المرور من جديد.',
  'Le délai de connexion est dépassé. Saisissez à nouveau votre mot de passe.',
);

export const BCRYPT_COST = 10;
const INVALID_CREDENTIALS = later('البريد الإلكتروني أو كلمة المرور غير صحيحة', 'Adresse e-mail ou mot de passe incorrect');

/** The user fields needed to issue a session. */
interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: string;
  agencyId: string;
  branchId: string | null;
  language: string | null;
  rights: string[];
  customRights: boolean;
  refundLimit: Prisma.Decimal | null;
}

@Injectable()
export class AuthService implements OnModuleInit {
  /**
   * Compared against when the email is unknown, so a failed login takes the
   * same time whether or not the account exists (no account enumeration by
   * timing).
   */
  private dummyHash = '';

  constructor(
    private jwtService: JwtService,
    private prisma: PrismaService,
    private refreshTokens: RefreshTokensService,
    private activity: ActivityService,
    private twoFactor: TwoFactorService,
  ) {}

  async onModuleInit() {
    this.dummyHash = await bcrypt.hash('not-a-real-password', BCRYPT_COST);
  }

  /**
   * Checks credentials and returns the session. Wrong email, wrong password
   * and disabled accounts give the same 401; a suspended agency gets its own
   * message once the password is right (it tells nothing to an attacker).
   * With two-step sign-in, the session waits for the code (loginWithCode);
   * the platform admin cannot enter without it (loginSetup, loginEnable).
   */
  async login(email: string, password: string): Promise<StartedSession | SignInStep> {
    const user = await this.prisma.user.findUnique({
      where: { email },
      include: { agency: { select: { isActive: true } } },
    });
    const passwordOk = await bcrypt.compare(password, user?.password ?? this.dummyHash);
    if (!user || !passwordOk || !user.isActive) throw new UnauthorizedException(INVALID_CREDENTIALS());
    if (!user.agency.isActive) throw new ForbiddenException(AGENCY_SUSPENDED());
    if (user.twoFactorEnabledAt) return this.signInStep(user.id, 'code');
    if (user.role === Role.SuperAdmin) return this.signInStep(user.id, 'setup');
    return this.startSession(user);
  }

  /** Second step: a code from the phone app, or a recovery code. */
  async loginWithCode(ticket: string, code: string): Promise<StartedSession> {
    const user = await this.ticketUser(ticket, 'code');
    const used = await this.twoFactor.check(user.id, code);
    if (!used) throw new BadRequestException(WRONG_CODE());
    const session = await this.startSession(user);
    if (used === 'app') return session;

    // Said to the person, and logged: a recovery code used by someone else would show here.
    const left = await this.twoFactor.recoveryCodesLeft(user.id);
    this.activity.record(
      user,
      'دخول برمز استرجاع',
      later(`سجّل الدخول برمز استرجاع، بقي ${left}`, `Connexion avec un code de secours, il en reste ${left}`),
    );
    return { ...session, body: { ...session.body, recoveryCodesLeft: left } };
  }

  /** The platform admin's first sign-in since it became mandatory: the QR code to scan. */
  async loginSetup(ticket: string) {
    const user = await this.ticketUser(ticket, 'setup');
    return this.twoFactor.start(user.id);
  }

  /** ...then the first code: two-step sign-in is on, and the session starts with the recovery codes. */
  async loginEnable(ticket: string, code: string): Promise<StartedSession> {
    const user = await this.ticketUser(ticket, 'setup');
    const recoveryCodes = await this.twoFactor.enable(user.id, code);
    this.activity.record(user, 'تفعيل التحقق بخطوتين', later('فعّل التحقق بخطوتين لحسابه', 'A activé la validation en deux étapes de son compte'));
    const session = await this.startSession(user);
    return { ...session, body: { ...session.body, recoveryCodes } };
  }

  /**
   * The ticket is signed with its own key (two-factor/keys.ts), so it can
   * never be used as a session token, nor a session token as a ticket.
   */
  private signInStep(userId: string, step: TicketClaims['step']): SignInStep {
    const claims: TicketClaims = { sub: userId, step };
    return { body: { twoFactor: step, ticket: this.jwtService.sign(claims, { secret: twoFactorKey('ticket'), expiresIn: TICKET_LIFETIME }) } };
  }

  /** The account a ticket is for, checked again: it may have been disabled in the meantime. */
  private async ticketUser(ticket: string, step: TicketClaims['step']) {
    let claims: TicketClaims;
    try {
      claims = this.jwtService.verify<TicketClaims>(ticket, { secret: twoFactorKey('ticket') });
    } catch {
      throw new UnauthorizedException(TICKET_EXPIRED());
    }
    if (claims.step !== step) throw new UnauthorizedException(TICKET_EXPIRED());
    const user = await this.prisma.user.findUnique({ where: { id: claims.sub }, include: { agency: { select: { isActive: true } } } });
    if (!user || !user.isActive) throw new UnauthorizedException(INVALID_CREDENTIALS());
    if (!user.agency.isActive) throw new ForbiddenException(AGENCY_SUSPENDED());
    return { ...user, userId: user.id };
  }

  /** A new sign-in: short access token in the body, refresh token for the cookie. */
  private async startSession(user: SessionUser): Promise<StartedSession> {
    return { body: this.issueSession(user), refresh: await this.refreshTokens.issue(user.id) };
  }

  /**
   * Exchanges the refresh cookie for a new access token (and, normally, a
   * new refresh token). The account and agency are checked again, so a
   * deactivated user or suspended agency cannot renew.
   */
  async refresh(token: string | undefined): Promise<StartedSession> {
    if (!token) throw new UnauthorizedException(SESSION_ENDED());
    const rotation = await this.refreshTokens.rotate(token);
    const user = await this.prisma.user.findUnique({
      where: { id: rotation.userId },
      include: { agency: { select: { isActive: true } } },
    });
    if (!user || !user.isActive || !user.agency.isActive) {
      await this.refreshTokens.revokeFamily(rotation.familyId);
      throw new UnauthorizedException(SESSION_ENDED());
    }
    return { body: this.issueSession(user), refresh: rotation.next };
  }

  /** Sign-out: the refresh token stops working at once, not when it expires. */
  async logout(token: string | undefined): Promise<void> {
    if (token) await this.refreshTokens.revoke(token);
  }

  /**
   * A signed-in user changes their own password. `refreshToken` is this
   * device's cookie: its sign-in goes on, those of other devices end. Wrong
   * answers are 400, not 401, which the frontend takes as an ended session.
   */
  async changePassword(caller: AuthUser, currentPassword: string, newPassword: string, refreshToken: string | undefined): Promise<void> {
    if (caller.impersonatedBy) throw new ForbiddenException(say(
      'لا يمكن تغيير كلمة المرور أثناء جلسة الدعم الفني',
      'Le mot de passe ne peut pas être changé pendant une session d’assistance',
    ));
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: caller.userId }, select: { password: true } });
    if (!(await bcrypt.compare(currentPassword, user.password))) throw new BadRequestException(say(
      'كلمة المرور الحالية غير صحيحة',
      'Le mot de passe actuel est incorrect',
    ));
    if (currentPassword === newPassword) throw new BadRequestException(say(
      'اختر كلمة مرور مختلفة عن الحالية',
      'Choisissez un mot de passe différent de l’actuel',
    ));

    await this.prisma.user.update({ where: { id: caller.userId }, data: { password: await bcrypt.hash(newPassword, BCRYPT_COST) } });
    await this.refreshTokens.revokeOthers(caller.userId, refreshToken);
    // A "forgot password" link asked for earlier must not set another one.
    await this.prisma.passwordResetToken.deleteMany({ where: { userId: caller.userId } });
    this.activity.record(caller, 'تغيير كلمة المرور', later('غيّر كلمة مرور حسابه', 'A changé le mot de passe de son compte'));
  }

  /** Remembers the caller's language, so it follows them to every device. */
  async setLanguage(caller: AuthUser, language: LanguageDto['language']): Promise<void> {
    // Support reads the page in its own language without changing the user's.
    if (caller.impersonatedBy) throw new ForbiddenException(say(
      'لا يمكن تغيير لغة الحساب أثناء جلسة الدعم الفني',
      'La langue du compte ne peut pas être changée pendant une session d’assistance',
    ));
    await this.prisma.user.update({ where: { id: caller.userId }, data: { language } });
  }

  async registerAgency(data: RegisterDto) {
    const existingAgency = await this.prisma.agency.findUnique({ where: { subdomain: data.subdomain } });
    if (existingAgency) throw new BadRequestException(say('اسم النطاق الفرعي محجوز بالفعل.', 'Ce sous-domaine est déjà pris.'));

    const existingUser = await this.prisma.user.findUnique({ where: { email: data.email } });
    if (existingUser) throw new BadRequestException(say('البريد الإلكتروني مستخدم بالفعل.', 'Cette adresse e-mail est déjà utilisée.'));

    const hashedPassword = await bcrypt.hash(data.password, BCRYPT_COST);

    const user = await this.prisma.$transaction(async (tx) => {
      const agency = await tx.agency.create({
        data: {
          name: data.agencyName,
          subdomain: data.subdomain,
          plan: 'basic',
          // No monthly target until the agency writes one (the column's default is a made-up one).
          settings: { create: { agencyName: data.agencyName, monthlyTarget: 0 } },
        },
      });
      const branch = await tx.branch.create({
        data: { name: say('الفرع الرئيسي', 'Succursale principale'), isMain: true, agencyId: agency.id },
      });
      return tx.user.create({
        data: {
          name: data.adminName,
          email: data.email,
          password: hashedPassword,
          role: Role.Admin,
          agencyId: agency.id,
          branchId: branch.id,
        },
      });
    });

    return this.startSession(user);
  }

  /**
   * Signs a token and returns what the frontend stores. The claims only
   * identify the user: JwtStrategy reloads role, branch and active flags
   * from the database on each request.
   */
  issueSession(user: SessionUser, options: { impersonatedBy?: string; expiresIn?: '1h' } = {}) {
    const isSystemAdmin = user.role === Role.SuperAdmin;
    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      isSystemAdmin,
      agencyId: user.agencyId,
      branchId: user.branchId,
      ...(options.impersonatedBy ? { impersonatedBy: options.impersonatedBy } : {}),
    };
    return {
      access_token: options.expiresIn ? this.jwtService.sign(payload, { expiresIn: options.expiresIn }) : this.jwtService.sign(payload),
      user: publicUser(user),
    };
  }

  /**
   * The signed-in user as stored now (GET /auth/me). The frontend calls it
   * when the app loads, so a role or branch change made since sign-in shows
   * up in the menu at once. JwtStrategy has already rejected disabled users
   * and suspended agencies.
   */
  async currentUser(caller: AuthUser) {
    const user = await this.prisma.user.findUnique({ where: { id: caller.userId }, select: { ...SESSION_USER_SELECT, branch: { select: { name: true } }, agency: { select: { _count: { select: { branches: true } } } } } });
    if (!user) throw new UnauthorizedException(INVALID_CREDENTIALS());
    // Nothing to tell apart in an agency with one branch.
    const branchName = user.agency._count.branches > 1 ? (user.branch?.name ?? null) : null;
    return { ...publicUser(user), branchName, impersonated: Boolean(caller.impersonatedBy) };
  }
}

const SESSION_USER_SELECT = {
  id: true,
  name: true,
  email: true,
  role: true,
  agencyId: true,
  branchId: true,
  language: true,
  rights: true,
  customRights: true,
  refundLimit: true,
} as const;

/**
 * What the frontend may know about the signed-in user (never the password
 * hash). `rights` are the effective ones (role defaults or the admin's
 * choice) so the app can hide what the person may not do; the API checks
 * them again on every request.
 */
function publicUser(user: SessionUser) {
  const admin = isAgencyAdmin(user);
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    isSystemAdmin: user.role === Role.SuperAdmin,
    agencyId: user.agencyId,
    branchId: user.branchId,
    language: user.language,
    rights: effectiveRights(user),
    refundLimit: admin || user.refundLimit === null ? null : user.refundLimit.toNumber(),
  };
}
