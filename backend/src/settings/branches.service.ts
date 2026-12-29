import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { Branch, Prisma } from '@prisma/client';
import { ActivityService } from '../activity/activity.service.js';
import type { AuthUser } from '../common/auth/auth-user.js';
import { assertUnchanged, noteEdit } from '../common/saving/record-edits.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SHIFT_OPEN } from '../shifts/till.js';
import { CreateBranchDto, UpdateBranchDto } from './dto/branch.dto.js';
import { say } from '../common/i18n/language.js';

/** Everything that can belong to a branch. Former staff count too: they are part of its history. */
const CONTENT_COUNTS = {
  users: true,
  financeTransactions: true,
  generalBookings: true,
  tillShifts: true,
  customers: true,
  umrahPackages: true,
  umrahBookings: true,
} as const satisfies Prisma.BranchCountOutputTypeSelect;

/**
 * The agency's branches. The main branch always stays open. Another one is
 * deleted only while nothing was ever recorded in it; after that it is
 * closed, so its bookings, payments and shifts keep their branch.
 */
@Injectable()
export class BranchesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activity: ActivityService,
  ) {}

  /** Open and closed branches, main first, with what the page needs to offer "close" or "delete". */
  async findAll(agencyId: string) {
    const [branches, staff] = await Promise.all([
      this.prisma.branch.findMany({
        where: { agencyId },
        include: { _count: { select: CONTENT_COUNTS } },
        orderBy: [{ isMain: 'desc' }, { createdAt: 'asc' }],
      }),
      this.prisma.user.groupBy({ by: ['branchId'], where: { agencyId, isActive: true }, _count: true }),
    ]);
    const active = new Map(staff.map((row) => [row.branchId, row._count]));
    return branches.map(({ _count, ...branch }) => ({
      ...branch,
      activeStaff: active.get(branch.id) ?? 0,
      inUse: Object.values(_count).some((count) => count > 0),
    }));
  }

  async create(user: AuthUser, dto: CreateBranchDto) {
    await this.assertNameFree(user.agencyId, dto.name);
    const branch = await this.prisma.$transaction((tx) => tx.branch.create({
      data: { name: dto.name, address: dto.address, phone: dto.phone, agencyId: user.agencyId },
    }));
    this.activity.record(user, 'إضافة فرع', branch.name);
    return branch;
  }

  async update(user: AuthUser, id: string, dto: UpdateBranchDto) {
    const branch = await this.findOrThrow(user.agencyId, id);
    if (dto.name && dto.name !== branch.name) await this.assertNameFree(user.agencyId, dto.name, id);
    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Branch" WHERE "id" = ${id} FOR UPDATE`;
      const stored = await tx.branch.findUniqueOrThrow({ where: { id } });
      await assertUnchanged(tx, user, id, dto, stored);
      const saved = await tx.branch.update({ where: { id }, data: { name: dto.name, address: dto.address, phone: dto.phone } });
      await noteEdit(tx, user, id, dto, stored, saved);
      return saved;
    });
    this.activity.record(user, 'تعديل فرع', () =>
      updated.name === branch.name ? branch.name : say(`${branch.name} أصبح ${updated.name}`, `${branch.name} devient ${updated.name}`),
    );
    return updated;
  }

  async close(user: AuthUser, id: string) {
    const branch = await this.findOrThrow(user.agencyId, id);
    if (branch.isMain) throw new ConflictException(say('لا يمكن إغلاق الفرع الرئيسي', 'La succursale principale ne peut pas être fermée'));
    if (branch.closedAt) throw new ConflictException(say('الفرع مغلق بالفعل', 'La succursale est déjà fermée'));
    await this.assertNoActiveStaff(id);
    const openShifts = await this.prisma.tillShift.count({ where: { branchId: id, status: SHIFT_OPEN } });
    if (openShifts > 0) throw new ConflictException(say(
      'يوجد صندوق يومي مفتوح في هذا الفرع. أغلق الصندوق أولاً.',
      'Une caisse est ouverte dans cette succursale. Fermez-la d’abord.',
    ));

    const closed = await this.prisma.branch.update({ where: { id }, data: { closedAt: new Date() } });
    this.activity.record(user, 'إغلاق فرع', branch.name);
    return closed;
  }

  async reopen(user: AuthUser, id: string) {
    const branch = await this.findOrThrow(user.agencyId, id);
    if (!branch.closedAt) throw new ConflictException(say('الفرع مفتوح بالفعل', 'La succursale est déjà ouverte'));
    const reopened = await this.prisma.branch.update({ where: { id }, data: { closedAt: null } });
    this.activity.record(user, 'إعادة فتح فرع', branch.name);
    return reopened;
  }

  /** Returns the deleted branch; 409 for the main branch or one that was used. */
  async remove(user: AuthUser, id: string) {
    const branch = await this.findOrThrow(user.agencyId, id);
    if (branch.isMain) throw new ConflictException(say('لا يمكن حذف الفرع الرئيسي', 'La succursale principale ne peut pas être supprimée'));
    await this.assertNoActiveStaff(id);
    const { _count } = await this.prisma.branch.findUniqueOrThrow({ where: { id }, select: { _count: { select: CONTENT_COUNTS } } });
    if (Object.values(_count).some((count) => count > 0)) {
      throw new ConflictException(say(
        'في هذا الفرع سجلات سابقة (حجوزات أو حركات أو موظفون). أغلقه بدل حذفه حتى يبقى السجل كاملاً.',
        'Cette succursale a un historique (réservations, opérations ou personnel). Fermez-la au lieu de la supprimer, pour garder l’historique complet.',
      ));
    }
    const deleted = await this.prisma.branch.delete({ where: { id } });
    this.activity.record(user, 'حذف فرع', branch.name);
    return deleted;
  }

  /** 404 whether the branch does not exist or belongs to another agency. */
  private async findOrThrow(agencyId: string, id: string): Promise<Branch> {
    const branch = await this.prisma.branch.findFirst({ where: { id, agencyId } });
    if (!branch) throw new NotFoundException(say('الفرع غير موجود', 'Succursale introuvable'));
    return branch;
  }

  /** Staff of a closed branch could see nothing and record nothing. */
  private async assertNoActiveStaff(branchId: string) {
    const count = await this.prisma.user.count({ where: { branchId, isActive: true } });
    if (count > 0) throw new ConflictException(say(
      `ما زال في الفرع موظفون (${count}). انقلهم إلى فرع آخر أولاً.`,
      `Du personnel travaille encore dans cette succursale (${count}). Affectez-le d’abord à une autre.`,
    ));
  }

  /** Two branches with one name cannot be told apart in the lists and reports. */
  private async assertNameFree(agencyId: string, name: string, exceptId?: string) {
    const taken = await this.prisma.branch.findFirst({ where: { agencyId, name, id: { not: exceptId } }, select: { closedAt: true } });
    if (taken) throw new ConflictException(taken.closedAt ? say(
      'يوجد فرع مغلق بهذا الاسم. أعد فتحه أو اختر اسماً آخر.',
      'Une succursale fermée porte ce nom. Rouvrez-la ou choisissez un autre nom.',
    ) : say('يوجد فرع بهذا الاسم', 'Une succursale porte déjà ce nom'));
  }
}
