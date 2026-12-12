import { ExtractJwt, Strategy } from 'passport-jwt';
import { PassportStrategy } from '@nestjs/passport';
import { Injectable } from '@nestjs/common';
import { env } from '../config/env.js';
import type { AuthUser } from '../common/auth/auth-user.js';
import type { Role } from '../common/auth/roles.js';

/** Claims signed by AuthService.login and by impersonation. */
interface JwtPayload {
  sub: string;
  email: string;
  role: Role;
  isSystemAdmin?: boolean;
  agencyId: string;
  branchId?: string | null;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor() {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: env().JWT_SECRET,
    });
  }

  /** Becomes `request.user`. */
  validate(payload: JwtPayload): AuthUser {
    return {
      userId: payload.sub,
      email: payload.email,
      role: payload.role,
      isSystemAdmin: payload.isSystemAdmin === true,
      agencyId: payload.agencyId,
      branchId: payload.branchId ?? null,
    };
  }
}
