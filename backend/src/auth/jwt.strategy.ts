import { ExtractJwt, Strategy } from 'passport-jwt';
import { PassportStrategy } from '@nestjs/passport';
import { Injectable } from '@nestjs/common';
import { env } from '../config/env.js';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor() {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: env().JWT_SECRET,
    });
  }

  async validate(payload: any) {
    // This payload is injected into request.user
    return { 
      userId: payload.sub, 
      email: payload.email,
      role: payload.role,
      isSystemAdmin: payload.isSystemAdmin,
      agencyId: payload.agencyId,
      branchId: payload.branchId
    };
  }
}
