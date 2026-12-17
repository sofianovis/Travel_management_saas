import { ExtractJwt, Strategy } from 'passport-jwt';
import { PassportStrategy } from '@nestjs/passport';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { env } from '../config/env.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AuthUser } from '../common/auth/auth-user.js';
import { Role } from '../common/auth/roles.js';
import { later } from '../common/i18n/language.js';

/** Claims signed by AuthService.login and by impersonation. */
export interface JwtPayload {
  sub: string;
  email: string;
  role: string;
  isSystemAdmin?: boolean;
  agencyId: string;
  branchId?: string | null;
  /** Set on impersonation tokens: the platform admin acting as this user. */
  impersonatedBy?: string;
}

export const ACCOUNT_DISABLED = later(
  'تم تعطيل هذا الحساب. يرجى التواصل مع مدير الوكالة.',
  'Ce compte est désactivé. Contactez l’administrateur de l’agence.',
);
export const AGENCY_SUSPENDED = later(
  'تم تعليق حساب الوكالة. يرجى التواصل مع إدارة المنصة.',
  'Le compte de l’agence est suspendu. Contactez l’administration de la plateforme.',
);

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private readonly prisma: PrismaService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: env().JWT_SECRET,
    });
  }

  /**
   * Becomes `request.user`. The token only proves who the caller is: role,
   * branch, agency and active flags are read from the database on every
   * request, so deactivating a user, suspending an agency or moving someone
   * to another branch or role takes effect immediately instead of when the
   * 7-day token expires (audit S7). One primary-key query per request.
   */
  async validate(payload: JwtPayload): Promise<AuthUser> {
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        email: true,
        role: true,
        isActive: true,
        agencyId: true,
        branchId: true,
        agency: { select: { isActive: true } },
      },
    });
    // A deleted user (or agency, which cascades) ends the session.
    if (!user || !user.isActive) throw new UnauthorizedException(ACCOUNT_DISABLED());
    if (!user.agency.isActive) throw new UnauthorizedException(AGENCY_SUSPENDED());

    return {
      userId: user.id,
      email: user.email,
      role: user.role as Role,
      isSystemAdmin: user.role === Role.SuperAdmin,
      agencyId: user.agencyId,
      branchId: user.branchId,
      impersonatedBy: payload.impersonatedBy,
    };
  }
}
