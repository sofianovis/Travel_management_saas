import { BadRequestException, ForbiddenException, Injectable, OnModuleInit, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service.js';
import { RegisterDto } from './dto/register.dto.js';
import { Role } from '../common/auth/roles.js';
import { AGENCY_SUSPENDED, JwtPayload } from './jwt.strategy.js';

const BCRYPT_COST = 10;
const INVALID_CREDENTIALS = 'البريد الإلكتروني أو كلمة المرور غير صحيحة';

/** The user fields needed to issue a session. */
interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: string;
  agencyId: string;
  branchId: string | null;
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
  ) {}

  async onModuleInit() {
    this.dummyHash = await bcrypt.hash('not-a-real-password', BCRYPT_COST);
  }

  /**
   * Checks credentials and returns the session. Wrong email, wrong password
   * and disabled accounts give the same 401; a suspended agency gets its own
   * message once the password is right (it tells nothing to an attacker).
   */
  async login(email: string, password: string) {
    const user = await this.prisma.user.findUnique({
      where: { email },
      include: { agency: { select: { isActive: true } } },
    });
    const passwordOk = await bcrypt.compare(password, user?.password ?? this.dummyHash);
    if (!user || !passwordOk || !user.isActive) throw new UnauthorizedException(INVALID_CREDENTIALS);
    if (!user.agency.isActive) throw new ForbiddenException(AGENCY_SUSPENDED);
    return this.issueSession(user);
  }

  async registerAgency(data: RegisterDto) {
    const existingAgency = await this.prisma.agency.findUnique({ where: { subdomain: data.subdomain } });
    if (existingAgency) throw new BadRequestException('اسم النطاق الفرعي محجوز بالفعل.');

    const existingUser = await this.prisma.user.findUnique({ where: { email: data.email } });
    if (existingUser) throw new BadRequestException('البريد الإلكتروني مستخدم بالفعل.');

    const hashedPassword = await bcrypt.hash(data.password, BCRYPT_COST);

    const user = await this.prisma.$transaction(async (tx) => {
      const agency = await tx.agency.create({
        data: {
          name: data.agencyName,
          subdomain: data.subdomain,
          plan: 'basic',
          settings: { create: { agencyName: data.agencyName } },
        },
      });
      const branch = await tx.branch.create({
        data: { name: 'الفرع الرئيسي', isMain: true, agencyId: agency.id },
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

    return this.issueSession(user);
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
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        isSystemAdmin,
        agencyId: user.agencyId,
        branchId: user.branchId,
      },
    };
  }
}
