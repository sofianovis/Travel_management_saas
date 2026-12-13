import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ActivityService } from '../activity/activity.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateCustomerDto, UpdateCustomerDto } from './dto/customer.dto.js';
import { FILE_SUMMARY, FilesService } from '../files/files.service.js';
import { dateOnly } from '../common/dates.js';

/** File metadata returned with a customer; the bytes come from GET /files/:id. */
const CUSTOMER_FILES = {
  photoFile: { select: FILE_SUMMARY },
  passportFile: { select: FILE_SUMMARY },
} as const;

@Injectable()
export class CustomersService {
  private readonly logger = new Logger(CustomersService.name);

  constructor(
    private prisma: PrismaService,
    private activityService: ActivityService,
    private filesService: FilesService,
  ) {}

  async create(dto: CreateCustomerDto, agencyId: string, branchId: string | null, userId: string) {
    const photo = await this.filesService.prepareLink(agencyId, 'customer_photo', dto.photoFileId, null);
    const passport = await this.filesService.prepareLink(agencyId, 'customer_passport', dto.passportFileId, null);
    const customer = await this.prisma.customer.create({
      // branchId records the creating user's branch (information only:
      // customers are shared agency-wide).
      data: { ...this.toData(dto), name: dto.name, agencyId, branchId, photoFileId: photo.value, passportFileId: passport.value },
      include: CUSTOMER_FILES,
    });

    this.activityService
      .logAction(userId, agencyId, branchId, 'عميل جديد', `تمت إضافة العميل ${customer.name}`)
      .catch((error: unknown) => this.logger.warn(`Activity log failed: ${String(error)}`));

    return customer;
  }

  findAll(agencyId: string) {
    // TODO(performance, roadmap step 14): paginate and stop returning every
    // transaction in the list response. Images are no longer inlined (step 7).
    return this.prisma.customer.findMany({
      where: { agencyId },
      include: { financeTransactions: true, ...CUSTOMER_FILES },
      orderBy: { joined: 'desc' },
    });
  }

  async findOne(id: string, agencyId: string) {
    const customer = await this.prisma.customer.findFirst({
      where: { id, agencyId },
      include: { financeTransactions: true, ...CUSTOMER_FILES },
    });
    if (!customer) throw new NotFoundException('العميل غير موجود');
    return customer;
  }

  async update(id: string, dto: UpdateCustomerDto, agencyId: string) {
    const existing = await this.findFiles(id, agencyId);
    const photo = await this.filesService.prepareLink(agencyId, 'customer_photo', dto.photoFileId, existing.photoFileId);
    const passport = await this.filesService.prepareLink(agencyId, 'customer_passport', dto.passportFileId, existing.passportFileId);
    const customer = await this.prisma.customer.update({
      where: { id },
      data: { ...this.toData(dto), name: dto.name, photoFileId: photo.value, passportFileId: passport.value },
      include: CUSTOMER_FILES,
    });
    await this.filesService.discard([photo.replaced, passport.replaced]);
    return customer;
  }

  /**
   * Hard delete. The foreign keys are ON DELETE SET NULL, so the customer's
   * bookings, payments and pilgrim entries are kept but lose their link.
   * TODO(decision pending): block deletion when history exists, or soft-delete.
   */
  async remove(id: string, agencyId: string) {
    const existing = await this.findFiles(id, agencyId);
    const deleted = await this.prisma.customer.delete({ where: { id } });
    // Passport scans are personal data: they go with the customer.
    await this.filesService.discard([existing.photoFileId, existing.passportFileId]);
    return deleted;
  }

  // ---------------------------------------------------------------------------

  /** The customer's file links; 404 if it is not in this agency (also for other agencies' ids). */
  private async findFiles(id: string, agencyId: string) {
    const found = await this.prisma.customer.findFirst({
      where: { id, agencyId },
      select: { photoFileId: true, passportFileId: true },
    });
    if (!found) throw new NotFoundException('العميل غير موجود');
    return found;
  }

  /**
   * Maps a validated DTO to Prisma data. Every column is listed explicitly,
   * so a field added to the DTO by mistake can never reach the database.
   * `undefined` values are ignored by Prisma (field left unchanged).
   */
  private toData(dto: UpdateCustomerDto) {
    return {
      nameLatin: dto.nameLatin,
      firstName: dto.firstName,
      lastName: dto.lastName,
      firstNameLatin: dto.firstNameLatin,
      lastNameLatin: dto.lastNameLatin,
      phone: dto.phone,
      whatsapp: dto.whatsapp,
      email: dto.email,
      type: dto.type,
      tags: dto.tags,
      gender: dto.gender,
      address: dto.address,
      wilaya: dto.wilaya,
      bloodType: dto.bloodType,
      nationality: dto.nationality,
      dateOfBirth: dateOnly(dto.dateOfBirth),
      placeOfBirth: dto.placeOfBirth,
      nin: dto.nin,
      passport: dto.passport,
      passportIssue: dateOnly(dto.passportIssue),
      passportExpiry: dateOnly(dto.passportExpiry),
      mahramName: dto.mahramName,
      mahramRelation: dto.mahramRelation,
      healthIssues: dto.healthIssues,
      notes: dto.notes,
      familyId: dto.familyId,
      familyRelation: dto.familyRelation,
      // Plain objects for the JSON column (not class instances).
      followUps: dto.followUps?.map(({ id, text, date, isDone }) => ({ id, text, date, isDone })),
    } satisfies Prisma.CustomerUpdateInput;
  }
}
