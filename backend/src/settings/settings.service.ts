import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service.js';
import { revokeUserSessions } from '../auth/refresh-tokens.service.js';
import { Role } from '../common/auth/roles.js';
import { UpdateSettingsDto } from './dto/update-settings.dto.js';
import { FILE_SUMMARY, FilesService } from '../files/files.service.js';

/** Logo metadata returned with the settings; the image comes from GET /files/:id. */
const SETTINGS_FILES = { logoFile: { select: FILE_SUMMARY } } as const;
import { CreateBranchDto, UpdateBranchDto } from './dto/branch.dto.js';
import { CreateUserDto, UpdateUserDto } from './dto/user.dto.js';

const BCRYPT_ROUNDS = 10;
const DEFAULT_AGENCY_NAME = 'وكالة جديدة';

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

@Injectable()
export class SettingsService {
  constructor(
    private prisma: PrismaService,
    private filesService: FilesService,
  ) {}

  // ==========================================
  // AGENCY SETTINGS
  // ==========================================

  async getSettings(agencyId: string) {
    const settings = await this.prisma.agencySettings.findUnique({ where: { agencyId }, include: SETTINGS_FILES });
    return (
      settings ??
      this.prisma.agencySettings.create({
        data: { agencyId, agencyName: DEFAULT_AGENCY_NAME },
        include: SETTINGS_FILES,
      })
    );
  }

  /** Upsert: agencies created before settings existed have no row yet. */
  async updateSettings(agencyId: string, dto: UpdateSettingsDto) {
    const { logoFileId, ...fields } = dto;
    const current = await this.prisma.agencySettings.findUnique({ where: { agencyId }, select: { logoFileId: true } });
    const logo = await this.filesService.prepareLink(agencyId, 'agency_logo', logoFileId, current?.logoFileId ?? null);
    const settings = await this.prisma.agencySettings.upsert({
      where: { agencyId },
      update: { ...fields, logoFileId: logo.value },
      create: { ...fields, logoFileId: logo.value, agencyId, agencyName: dto.agencyName ?? DEFAULT_AGENCY_NAME },
      include: SETTINGS_FILES,
    });
    await this.filesService.discard([logo.replaced]);
    return settings;
  }

  // ==========================================
  // BRANCHES
  // ==========================================

  getBranches(agencyId: string) {
    return this.prisma.branch.findMany({
      where: { agencyId },
      orderBy: { createdAt: 'asc' },
    });
  }

  createBranch(agencyId: string, dto: CreateBranchDto) {
    return this.prisma.branch.create({
      data: { name: dto.name, address: dto.address, phone: dto.phone, agencyId },
    });
  }

  async updateBranch(agencyId: string, id: string, dto: UpdateBranchDto) {
    await this.findBranchOrThrow(agencyId, id);
    return this.prisma.branch.update({
      where: { id },
      data: { name: dto.name, address: dto.address, phone: dto.phone },
    });
  }

  /**
   * Returns the deleted branch, 404 when it is not this agency's, 409 for the
   * main branch (an agency must keep one). It used to answer {count: 0} in
   * both cases, which the page could not tell from success (audit Q7).
   * Its users, records and shifts keep their data with branchId set to NULL.
   */
  async deleteBranch(agencyId: string, id: string) {
    const branch = await this.prisma.branch.findFirst({ where: { id, agencyId } });
    if (!branch) throw new NotFoundException('الفرع غير موجود');
    if (branch.isMain) throw new ConflictException('لا يمكن حذف الفرع الرئيسي');
    return this.prisma.branch.delete({ where: { id } });
  }

  // ==========================================
  // USERS (STAFF)
  // ==========================================

  getUsers(agencyId: string) {
    return this.prisma.user.findMany({
      where: { agencyId, isActive: true },
      select: PUBLIC_USER_SELECT,
      orderBy: { createdAt: 'asc' },
    });
  }

  async createUser(agencyId: string, dto: CreateUserDto) {
    if (dto.branchId) await this.findBranchOrThrow(agencyId, dto.branchId);
    await this.assertEmailAvailable(dto.email);

    return this.prisma.user.create({
      data: {
        name: dto.name,
        email: dto.email,
        password: await bcrypt.hash(dto.password, BCRYPT_ROUNDS),
        role: dto.role ?? Role.Employee,
        branchId: dto.branchId ?? null,
        agencyId,
      },
      select: PUBLIC_USER_SELECT,
    });
  }

  /**
   * Updates a staff account of the caller's agency.
   * Only the fields listed here can change; `agencyId`, `isActive` and the
   * `superadmin` role can never be set from this endpoint.
   */
  async updateUser(agencyId: string, id: string, dto: UpdateUserDto, callerRole: string) {
    const target = await this.prisma.user.findFirst({ where: { id, agencyId } });
    if (!target) throw new NotFoundException('الموظف غير موجود');
    this.assertCanManage(target.role, callerRole);

    if (dto.branchId) await this.findBranchOrThrow(agencyId, dto.branchId);
    if (dto.email && dto.email !== target.email) await this.assertEmailAvailable(dto.email);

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
    return updated;
  }

  /** Soft delete: deactivates the account so history stays attributable. */
  async deleteUser(agencyId: string, id: string, callerRole: string) {
    const target = await this.prisma.user.findFirst({ where: { id, agencyId } });
    if (!target) throw new NotFoundException('الموظف غير موجود');
    this.assertCanManage(target.role, callerRole);

    const deactivated = await this.prisma.user.update({
      where: { id },
      data: { isActive: false },
      select: PUBLIC_USER_SELECT,
    });
    await revokeUserSessions(this.prisma, id);
    return deactivated;
  }

  // ==========================
  // BILLING / INVOICES (not implemented yet)
  // ==========================

  async getInvoices(_agencyId: string) {
    return [];
  }

  async simulatePayment(_agencyId: string, _invoiceId: string) {
    return { count: 0 };
  }

  // ==========================
  // HELPERS
  // ==========================

  private async findBranchOrThrow(agencyId: string, branchId: string) {
    const branch = await this.prisma.branch.findFirst({ where: { id: branchId, agencyId } });
    // Same message whether the branch does not exist or belongs to another
    // agency, so ids of other tenants cannot be probed.
    if (!branch) throw new BadRequestException('الفرع غير موجود');
    return branch;
  }

  private async assertEmailAvailable(email: string) {
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) throw new ConflictException('البريد الإلكتروني مستخدم بالفعل');
  }

  /** A platform superadmin account can only be changed by a superadmin. */
  private assertCanManage(targetRole: string, callerRole: string) {
    if (targetRole === Role.SuperAdmin && callerRole !== Role.SuperAdmin) {
      throw new ForbiddenException('لا يمكنك تعديل حساب مدير المنصة');
    }
  }
}
