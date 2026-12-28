import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma, User } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { ActivityService } from '../activity/activity.service.js';
import { revokeUserSessions } from '../auth/refresh-tokens.service.js';
import { resetTwoFactor } from '../auth/two-factor/two-factor.service.js';
import type { AuthUser } from '../common/auth/auth-user.js';
import { assertOpenBranch } from '../common/auth/open-branch.js';
import { isAgencyAdmin, Role } from '../common/auth/roles.js';
import { effectiveRights, RIGHT_NAMES, RIGHTS, ROLE_RIGHTS, type Right } from '../common/auth/rights.js';
import { assertUnchanged, noteEdit } from '../common/saving/record-edits.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateUserDto, ReactivateUserDto, UpdateUserDto } from './dto/user.dto.js';
import { later, say, type Text } from '../common/i18n/language.js';

const BCRYPT_ROUNDS = 10;

/** Role names used in the activity log. */
const ROLE_LABELS: Record<Role, Text> = {
  superadmin: later('مدير المنصة', 'administrateur de la plateforme'),
  admin: later('مدير الوكالة', 'administrateur de l’agence'),
  branch_manager: later('مدير فرع', 'responsable de succursale'),
  employee: later('موظف', 'employé'),
};
const roleLabel = (role: string) => ROLE_LABELS[role as Role]?.() ?? role;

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
  rights: true,
  customRights: true,
  refundLimit: true,
  twoFactorEnabledAt: true,
} as const;

type StoredRights = { role: string; rights: string[]; customRights: boolean };

/**
 * What to store for a person's rights (phase 1, piece 3); undefined: no
 * change. Admins have every right, so nothing is stored for them. A list
 * equal to the role's defaults is stored as "the defaults", so it follows
 * later changes to them. A new role without a list brings its defaults.
 */
function rightsToStore(role: string, chosen: readonly Right[] | null | undefined, current?: StoredRights) {
  const defaults = { rights: [] as string[], customRights: false };
  if (isAgencyAdmin({ role }) || chosen === null) return defaults;
  if (chosen === undefined) return current?.role === role ? undefined : defaults;
  const sorted = RIGHTS.filter((right) => chosen.includes(right));
  const roleDefaults: readonly Right[] = ROLE_RIGHTS[role as keyof typeof ROLE_RIGHTS] ?? [];
  const same = sorted.length === roleDefaults.length && sorted.every((right) => roleDefaults.includes(right));
  return same ? defaults : { rights: sorted, customRights: true };
}

/** A staff account as the settings page shows it: `rights` are the effective ones. */
const present = <T extends StoredRights>(user: T) => ({ ...user, rights: effectiveRights(user) });

/** The log line for a change of rights: "+ added, − removed". */
function rightsChange(before: StoredRights, after: StoredRights): string | false {
  const was = effectiveRights(before);
  const now = effectiveRights(after);
  const added = now.filter((right) => !was.includes(right)).map((right) => `+ ${RIGHT_NAMES[right]()}`);
  const removed = was.filter((right) => !now.includes(right)).map((right) => `− ${RIGHT_NAMES[right]()}`);
  const all = [...added, ...removed];
  return all.length > 0 && `${say('الصلاحيات', 'droits')}${say(': ', ' : ')}${all.join(say('، ', ', '))}`;
}

const sameLimit = (a: Prisma.Decimal | null, b: Prisma.Decimal | null) => (a === null || b === null ? a === b : a.equals(b));

const limitText = (limit: { toString(): string } | null) => (limit === null ? say('بدون حد', 'sans plafond') : `${limit} ${say('د.ج', 'DA')}`);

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
  async findAll(agencyId: string) {
    const users = await this.prisma.user.findMany({
      where: { agencyId },
      select: PUBLIC_USER_SELECT,
      orderBy: [{ isActive: 'desc' }, { createdAt: 'asc' }],
    });
    return users.map(present);
  }

  async create(caller: AuthUser, dto: CreateUserDto) {
    if (dto.branchId) await assertOpenBranch(this.prisma, dto.branchId, caller.agencyId);
    await this.assertEmailAvailable(dto.email, caller.agencyId);

    const role = dto.role ?? Role.Employee;
    const password = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);
    const created = await this.prisma.$transaction((tx) => tx.user.create({
      data: {
        name: dto.name,
        email: dto.email,
        password,
        role,
        branchId: dto.branchId ?? null,
        agencyId: caller.agencyId,
        ...rightsToStore(role, dto.rights),
        refundLimit: isAgencyAdmin({ role }) ? null : (dto.refundLimit ?? null),
      },
      select: PUBLIC_USER_SELECT,
    }));
    this.activity.record(caller, 'إضافة موظف', () =>
      [
        `${created.name} (${roleLabel(created.role)})`,
        created.customRights && rightsChange({ ...created, customRights: false }, created),
        created.refundLimit !== null && `${say('حد إرجاع المال اليومي', 'plafond de remboursement par jour')}${say(': ', ' : ')}${limitText(created.refundLimit)}`,
      ].filter(Boolean).join(say('، ', ', ')),
    );
    return present(created);
  }

  /**
   * Only the fields listed here can change; `agencyId`, `isActive` and the
   * `superadmin` role can never be set from this endpoint.
   */
  async update(caller: AuthUser, id: string, dto: UpdateUserDto) {
    const target = await this.findOrThrow(caller, id);
    if (!target.isActive) throw new ConflictException(say(
      'الحساب معطل. أعد تفعيله قبل تعديله.',
      'Ce compte est désactivé. Réactivez-le avant de le modifier.',
    ));
    if (id === caller.userId) {
      if (dto.role && dto.role !== target.role) throw new ConflictException(say(
        'لا يمكنك تغيير صلاحيتك بنفسك',
        'Vous ne pouvez pas changer votre propre rôle',
      ));
      // There, the current password is asked for.
      if (dto.password) throw new ConflictException(say(
        'غيّر كلمة مرورك من تبويب «حسابي»',
        'Changez votre mot de passe dans l’onglet « Mon compte »',
      ));
    }
    if (dto.branchId && dto.branchId !== target.branchId) await assertOpenBranch(this.prisma, dto.branchId, caller.agencyId);
    if (dto.email && dto.email !== target.email) await this.assertEmailAvailable(dto.email, caller.agencyId);

    // Only hashed when a new password was actually typed.
    const password = dto.password ? await bcrypt.hash(dto.password, BCRYPT_ROUNDS) : undefined;
    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${id} FOR UPDATE`;
      const shown = present(await tx.user.findUniqueOrThrow({ where: { id }, select: PUBLIC_USER_SELECT }));
      // In the order they are kept, whatever the page's: the same rights are not a change.
      const sent = { ...dto, rights: dto.rights && RIGHTS.filter((right) => dto.rights?.includes(right)) };
      await assertUnchanged(tx, caller, id, sent, shown);
      const role = dto.role ?? shown.role;
      const saved = await tx.user.update({
        where: { id },
        data: {
          name: dto.name,
          email: dto.email,
          role: dto.role,
          branchId: dto.branchId,
          // Read again on the person's next request: no need to sign in again.
          ...rightsToStore(role, dto.rights, shown),
          refundLimit: isAgencyAdmin({ role }) ? null : dto.refundLimit,
          password,
        },
        select: PUBLIC_USER_SELECT,
      });
      // A new password signs the account out everywhere (e.g. after a leak).
      // It also makes an earlier "forgot password" link useless. With the
      // password or not at all: a leaked one must not keep its sessions.
      if (dto.password) {
        await revokeUserSessions(tx, id);
        await tx.passwordResetToken.deleteMany({ where: { userId: id } });
      }
      await noteEdit(tx, caller, id, sent, shown, present(saved));
      return saved;
    });

    const changes = () => [
      updated.name !== target.name && say(`الاسم: ${updated.name}`, `nom : ${updated.name}`),
      updated.email !== target.email && say(`البريد: ${updated.email}`, `e-mail : ${updated.email}`),
      updated.role !== target.role && say(`الصلاحية: ${roleLabel(updated.role)}`, `rôle : ${roleLabel(updated.role)}`),
      updated.branchId !== target.branchId && say(`الفرع: ${updated.branch?.name ?? 'بدون فرع'}`, `succursale : ${updated.branch?.name ?? 'aucune'}`),
      rightsChange(target, updated),
      !sameLimit(target.refundLimit, updated.refundLimit) &&
        `${say('حد إرجاع المال اليومي', 'plafond de remboursement par jour')}${say(': ', ' : ')}${limitText(updated.refundLimit)}`,
      dto.password && say('كلمة مرور جديدة', 'nouveau mot de passe'),
    ].filter(Boolean);
    if (changes().length > 0) {
      this.activity.record(caller, 'تعديل موظف', () => `${target.name}${say(': ', ' : ')}${changes().join(say('، ', ', '))}`);
    }
    return present(updated);
  }

  /** The account can no longer sign in, at once; history stays attributable. */
  async deactivate(caller: AuthUser, id: string) {
    const target = await this.findOrThrow(caller, id);
    if (id === caller.userId) throw new ConflictException(say('لا يمكنك تعطيل حسابك بنفسك', 'Vous ne pouvez pas désactiver votre propre compte'));
    if (!target.isActive) throw new ConflictException(say('الحساب معطل بالفعل', 'Ce compte est déjà désactivé'));

    // Together: an account must not be off while its sessions go on.
    const updated = await this.prisma.$transaction(async (tx) => {
      await revokeUserSessions(tx, id);
      return tx.user.update({ where: { id }, data: { isActive: false }, select: PUBLIC_USER_SELECT });
    });
    this.activity.record(caller, 'تعطيل موظف', target.name);
    return present(updated);
  }

  /** Gives a former staff member their account back, with the same email and password. */
  async reactivate(caller: AuthUser, id: string, dto: ReactivateUserDto) {
    const target = await this.findOrThrow(caller, id);
    if (target.isActive) throw new ConflictException(say('الحساب مفعّل بالفعل', 'Ce compte est déjà actif'));
    const branchId = dto.branchId === undefined ? target.branchId : dto.branchId;
    if (branchId) await assertOpenBranch(this.prisma, branchId, caller.agencyId);

    const updated = await this.prisma.user.update({ where: { id }, data: { isActive: true, branchId }, select: PUBLIC_USER_SELECT });
    this.activity.record(caller, 'إعادة تفعيل موظف', target.name);
    return present(updated);
  }

  /**
   * Two-step sign-in off, for a lost phone: the person signs in with the
   * password alone and sets it up again. Their open sign-ins end.
   */
  async resetTwoFactor(caller: AuthUser, id: string) {
    const target = await this.findOrThrow(caller, id);
    if (id === caller.userId) throw new ConflictException(say(
      'أوقف التحقق بخطوتين لحسابك من تبويب «حسابي»',
      'Désactivez la validation en deux étapes de votre compte dans l’onglet « Mon compte »',
    ));
    if (!target.twoFactorEnabledAt) throw new ConflictException(say(
      'التحقق بخطوتين غير مفعّل لهذا الحساب',
      'La validation en deux étapes n’est pas activée pour ce compte',
    ));
    await resetTwoFactor(this.prisma, id);
    this.activity.record(caller, 'إيقاف التحقق بخطوتين', () => say(
      `أوقف التحقق بخطوتين لحساب ${target.name}`,
      `A désactivé la validation en deux étapes du compte de ${target.name}`,
    ));
    return present(await this.prisma.user.findUniqueOrThrow({ where: { id }, select: PUBLIC_USER_SELECT }));
  }

  /** 404 for other agencies' accounts; a platform admin's account can only be changed by a platform admin. */
  private async findOrThrow(caller: AuthUser, id: string): Promise<User> {
    const target = await this.prisma.user.findFirst({ where: { id, agencyId: caller.agencyId } });
    if (!target) throw new NotFoundException(say('الموظف غير موجود', 'Compte introuvable'));
    if (target.role === Role.SuperAdmin && caller.role !== Role.SuperAdmin) {
      throw new ForbiddenException(say(
        'لا يمكنك تعديل حساب مدير المنصة',
        'Vous ne pouvez pas modifier le compte d’un administrateur de la plateforme',
      ));
    }
    return target;
  }

  /** Emails are unique on the whole platform, because they identify the account at sign-in. */
  private async assertEmailAvailable(email: string, agencyId: string) {
    const existing = await this.prisma.user.findUnique({ where: { email }, select: { agencyId: true, isActive: true } });
    if (!existing) return;
    // Only said about the caller's own former staff.
    const former = existing.agencyId === agencyId && !existing.isActive;
    throw new ConflictException(former ? say(
      'هذا البريد لحساب معطل في وكالتك. أعد تفعيله من قائمة الموظفين السابقين.',
      'Cette adresse est celle d’un compte désactivé de votre agence. Réactivez-le dans la liste des anciens comptes.',
    ) : say('البريد الإلكتروني مستخدم بالفعل', 'Cette adresse e-mail est déjà utilisée'));
  }
}
