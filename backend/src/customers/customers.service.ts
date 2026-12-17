import { ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ActivityService } from '../activity/activity.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateCustomerDto, ListCustomersQueryDto, UpdateCustomerDto } from './dto/customer.dto.js';
import { pageArgs, type Page } from '../common/pagination.js';
import { FILE_SUMMARY, FilesService } from '../files/files.service.js';
import { dateOnly } from '../common/dates.js';
import { bookingTotals } from '../umrah/umrah-rules.js';
import { say } from '../common/i18n/language.js';

/** File metadata returned with a customer; the bytes come from GET /files/:id. */
const CUSTOMER_FILES = {
  photoFile: { select: FILE_SUMMARY },
  passportFile: { select: FILE_SUMMARY },
} as const;

/**
 * The light fields other pages need to pick or name a customer (bookings,
 * finance, umrah, dashboard, navbar search): no files, notes or history.
 * Each page moves to search-as-you-type pickers when it is split (step 14).
 */
const CUSTOMER_SUMMARY = {
  id: true,
  name: true,
  nameLatin: true,
  phone: true,
  passport: true,
  type: true,
  tags: true,
  familyId: true,
  familyRelation: true,
  joined: true,
} as const satisfies Prisma.CustomerSelect;

/** A passport expiring within this many days counts as "expiring soon". */
export const PASSPORT_WARNING_DAYS = 180;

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
      .logAction(userId, agencyId, branchId, 'عميل جديد', () => say(`تمت إضافة العميل ${customer.name}`, `Client ajouté : ${customer.name}`))
      .catch((error: unknown) => this.logger.warn(`Activity log failed: ${String(error)}`));

    return customer;
  }

  /** One page of the agency's customers, newest first, filtered by search and type. */
  async findPage(agencyId: string, query: ListCustomersQueryDto): Promise<Page<unknown>> {
    const where: Prisma.CustomerWhereInput = { agencyId, ...(query.type ? { type: query.type } : {}) };
    if (query.search) {
      const contains = { contains: query.search, mode: 'insensitive' as const };
      where.OR = (['name', 'nameLatin', 'phone', 'whatsapp', 'email', 'passport', 'nin'] as const).map((field) => ({
        [field]: contains,
      }));
    }
    const [items, total] = await this.prisma.$transaction([
      this.prisma.customer.findMany({
        where,
        include: CUSTOMER_FILES,
        // id breaks ties, so rows never move between pages.
        orderBy: [{ joined: 'desc' }, { id: 'asc' }],
        ...pageArgs(query),
      }),
      this.prisma.customer.count({ where }),
    ]);
    return { items, total, page: query.page, pageSize: query.pageSize };
  }

  /** Every customer of the agency, light fields only, by name. */
  findSummary(agencyId: string) {
    return this.prisma.customer.findMany({
      where: { agencyId },
      select: CUSTOMER_SUMMARY,
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
  }

  /** The numbers on top of the customers page, counted by the database. */
  async stats(agencyId: string, today = new Date()) {
    const soon = new Date(today);
    soon.setUTCDate(soon.getUTCDate() + PASSPORT_WARNING_DAYS);
    const [total, byType, passportsExpiring] = await this.prisma.$transaction([
      this.prisma.customer.count({ where: { agencyId } }),
      this.prisma.customer.groupBy({ by: ['type'], where: { agencyId }, orderBy: { type: 'asc' }, _count: { _all: true } }),
      this.prisma.customer.count({ where: { agencyId, passportExpiry: { gte: dateOnly(today.toISOString().slice(0, 10)), lte: soon } } }),
    ]);
    const countOf = (type: string) => {
      const row = byType.find((r) => r.type === type);
      return row && typeof row._count === 'object' ? (row._count._all ?? 0) : 0;
    };
    return { total, vip: countOf('VIP'), corporate: countOf('Corporate'), passportsExpiring };
  }

  /**
   * One customer with their own history: payments (newest first), the Umrah
   * trips they travel on (`pilgrims`, whoever pays) and the Umrah bookings
   * they pay for (`umrahBookings`, with their balance).
   */
  async findOne(id: string, agencyId: string) {
    const customer = await this.prisma.customer.findFirst({
      where: { id, agencyId },
      include: {
        ...CUSTOMER_FILES,
        financeTransactions: { orderBy: [{ date: 'desc' }, { createdAt: 'desc' }] },
        pilgrims: {
          select: {
            id: true,
            roomType: true,
            visaStatus: true,
            package: { select: { id: true, name: true, departure: true, returnDate: true, status: true } },
          },
          orderBy: [{ package: { departure: { sort: 'desc', nulls: 'last' } } }, { id: 'asc' }],
        },
        umrahBookings: {
          select: {
            id: true,
            reference: true,
            paidAmount: true,
            cancellationFees: true,
            package: { select: { id: true, name: true } },
            pilgrims: { select: { price: true } },
          },
          orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        },
      },
    });
    if (!customer) throw new NotFoundException(say('العميل غير موجود', 'Client introuvable'));
    return {
      ...customer,
      umrahBookings: customer.umrahBookings.map(({ pilgrims, ...booking }) => ({
        ...booking,
        places: pilgrims.length,
        ...bookingTotals({ ...booking, pilgrims }),
      })),
    };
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
   * Deletes a customer who has no history. One with bookings, payments or
   * Umrah places is refused (409), so money and travel records always keep
   * their customer (decided in step 14).
   */
  async remove(id: string, agencyId: string) {
    const existing = await this.findFiles(id, agencyId);
    const history = await this.prisma.customer.findUnique({
      where: { id },
      select: { _count: { select: { generalBookings: true, financeTransactions: true, pilgrims: true, umrahBookings: true } } },
    });
    const counts = history?._count;
    if (counts && counts.generalBookings + counts.financeTransactions + counts.pilgrims + counts.umrahBookings > 0) {
      throw new ConflictException(
        say(
          `لا يمكن حذف العميل لأن له سجلاً (حجوزات: ${counts.generalBookings}، مدفوعات: ${counts.financeTransactions}، رحلات عمرة: ${counts.pilgrims}، حجوزات عمرة: ${counts.umrahBookings})`,
          `Impossible de supprimer ce client : il a un historique (réservations : ${counts.generalBookings}, paiements : ${counts.financeTransactions}, voyages Omra : ${counts.pilgrims}, réservations Omra : ${counts.umrahBookings})`,
        ),
      );
    }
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
    if (!found) throw new NotFoundException(say('العميل غير موجود', 'Client introuvable'));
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
