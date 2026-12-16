import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { User } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { ActivityService } from '../activity/activity.service.js';
import { revokeUserSessions } from '../auth/refresh-tokens.service.js';
import type { AuthUser } from '../common/auth/auth-user.js';
import { assertOpenBranch } from '../common/auth/open-branch.js';
import { Role } from '../common/auth/roles.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateUserDto, ReactivateUserDto, UpdateUserDto } from './dto/user.dto.js';

const BCRYPT_ROUNDS = 10;

/** Role names used in the activity log. */
const ROLE_LABELS: Record<Role, string> = {
  superadmin: 'مدير المنصة',
  admin: 'مدير الوكالة',
  branch_manager: 'مدير فرع',
  employee: 'موظف',
};
const roleLabel = (role: string) => ROLE_LABELS[role as Role] ?? role;

/**
 * User fields that are safe to return to the client.
 * The password hash is never selected (audit finding S6).
 */
const PUBLIC_USER_SELECT = {
  id: true,
  agencyId: true,
  branchId: true,
  email: true,
  role: true,
  name: true,
  isActive: true,
  createdAt: true,
  branch: true,
} as const;

/**
 * Staff accounts. Admins cannot demote, deactivate or lock out themselves,
 * which also guarantees that an agency always keeps an active admin.
 */
@Injectable()
export class StaffService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activity: ActivityService,
  ) {}

  /** Active accounts first, then former staff. */
  findAll(agencyId: string) {
    return this.prisma.user.findMany({
      where: { agencyId },
      select: PUBLIC_USER_SELECT,
      orderBy: [{ isActive: 'desc' }, { createdAt: 'asc' }],
    });
  }

  async create(caller: AuthUser, dto: CreateUserDto) {
    if (dto.branchId) await assertOpenBranch(this.prisma, dto.branchId, caller.agencyId);
    await this.assertEmailAvailable(dto.email, caller.agencyId);

    const created = await this.prisma.user.create({
      data: {
        name: dto.name,
        email: dto.email,
        password: await bcrypt.hash(dto.password, BCRYPT_ROUNDS),
        role: dto.role ?? Role.Employee,
        branchId: dto.branchId ?? null,
        agencyId: caller.agencyId,
      },
      select: PUBLIC_USER_SELECT,
    });
    this.activity.record(caller, 'إضافة موظف', `${created.name} (${roleLabel(created.role)})`);
    return created;
  }

  /**
   * Only the fields listed here can change; `agencyId`, `isActive` and the
   * `superadmin` role can never be set from this endpoint.
   */
  async update(caller: AuthUser, id: string, dto: UpdateUserDto) {
    const target = await this.findOrThrow(caller, id);
    if (!target.isActive) throw new ConflictException('الحساب معطل. أعد تفعيله قبل تعديله.');
    if (id === caller.userId) {
      if (dto.role && dto.role !== target.role) throw new ConflictException('لا يمكنك تغيير صلاحيتك بنفسك');
      // There, the current password is asked for.
      if (dto.password) throw new ConflictException('غيّر كلمة مرورك من تبويب «حسابي»');
    }
    if (dto.branchId && dto.branchId !== target.branchId) await assertOpenBranch(this.prisma, dto.branchId, caller.agencyId);
    if (dto.email && dto.email !== target.email) await this.assertEmailAvailable(dto.email, caller.agencyId);

    const updated = await this.prisma.user.update({
      where: { id },
      data: {
        name: dto.name,
        email: dto.email,
        role: dto.role,
        branchId: dto.branchId,
        // Only re-hash when a new password was actually typed.
        password: dto.password ? await bcrypt.hash(dto.password, BCRYPT_ROUNDS) : undefined,
      },
      select: PUBLIC_USER_SELECT,
    });
    // A new password signs the account out everywhere (e.g. after a leak).
    if (dto.password) await revokeUserSessions(this.prisma, id);

    const changes = [
      updated.name !== target.name && `الاسم: ${updated.name}`,
      updated.email !== target.email && `البريد: ${updated.email}`,
      updated.role !== target.role && `الصلاحية: ${roleLabel(updated.role)}`,
      updated.branchId !== target.branchId && `الفرع: ${updated.branch?.name ?? 'بدون فرع'}`,
      dto.password && 'كلمة مرور جديدة',
    ].filter(Boolean);
    if (changes.length > 0) this.activity.record(caller, 'تعديل موظف', `${target.name}: ${changes.join('، ')}`);
    return updated;
  }

  /** The account can no longer sign in, at once; history stays attributable. */
  async deactivate(caller: AuthUser, id: string) {
    const target = await this.findOrThrow(caller, id);
    if (id === caller.userId) throw new ConflictException('لا يمكنك تعطيل حسابك بنفسك');
    if (!target.isActive) throw new ConflictException('الحساب معطل بالفعل');

    const updated = await this.prisma.user.update({ where: { id }, data: { isActive: false }, select: PUBLIC_USER_SELECT });
    await revokeUserSessions(this.prisma, id);
    this.activity.record(caller, 'تعطيل موظف', target.name);
    return updated;
  }

  /** Gives a former staff member their account back, with the same email and password. */
  async reactivate(caller: AuthUser, id: string, dto: ReactivateUserDto) {
    const target = await this.findOrThrow(caller, id);
    if (target.isActive) throw new ConflictException('الحساب مفعّل بالفعل');
    const branchId = dto.branchId === undefined ? target.branchId : dto.branchId;
    if (branchId) await assertOpenBranch(this.prisma, branchId, caller.agencyId);

    const updated = await this.prisma.user.update({ where: { id }, data: { isActive: true, branchId }, select: PUBLIC_USER_SELECT });
    this.activity.record(caller, 'إعادة تفعيل موظف', target.name);
    return updated;
  }

  /** 404 for other agencies' accounts; a platform admin's account can only be changed by a platform admin. */
  private async findOrThrow(caller: AuthUser, id: string): Promise<User> {
    const target = await this.prisma.user.findFirst({ where: { id, agencyId: caller.agencyId } });
    if (!target) throw new NotFoundException('الموظف غير موجود');
    if (target.role === Role.SuperAdmin && caller.role !== Role.SuperAdmin) {
      throw new ForbiddenException('لا يمكنك تعديل حساب مدير المنصة');
    }
    return target;
  }

  /** Emails are unique on the whole platform, because they identify the account at sign-in. */
  private async assertEmailAvailable(email: string, agencyId: string) {
    const existing = await this.prisma.user.findUnique({ where: { email }, select: { agencyId: true, isActive: true } });
    if (!existing) return;
    // Only said about the caller's own former staff.
    const former = existing.agencyId === agencyId && !existing.isActive;
    throw new ConflictException(former ? 'هذا البريد لحساب معطل في وكالتك. أعد تفعيله من قائمة الموظفين السابقين.' : 'البريد الإلكتروني مستخدم بالفعل');
  }
}
