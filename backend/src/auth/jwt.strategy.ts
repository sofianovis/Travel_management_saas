import { ExtractJwt, Strategy } from 'passport-jwt';
import { PassportStrategy } from '@nestjs/passport';
import { Injectable } from '@nestjs/common';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor() {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: process.env.JWT_SECRET || 'SUPER_SECRET_KEY_123',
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
