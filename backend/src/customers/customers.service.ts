import { ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { AuthUser } from '../common/auth/auth-user.js';
import { assertUnchanged, mergeList, noteEdit } from '../common/saving/record-edits.js';
import { ActivityService } from '../activity/activity.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateCustomerDto, CustomerMatchQueryDto, ListCustomersQueryDto, MAX_FOLLOW_UPS, MAX_TAGS, NIN_LABEL, PASSPORT_LABEL, UpdateCustomerDto } from './dto/customer.dto.js';
import { pageArgs, type Page } from '../common/pagination.js';
import { FILE_SUMMARY, FilesService, replacedFile } from '../files/files.service.js';
import { addDays, businessDate, dateOnly, dayOf } from '../common/dates.js';
import { textMatcher } from '../common/search-text.js';
import { assertRight } from '../common/auth/rights.js';
import { isBanned } from './banned.js';
import { samePersonAs, type Person } from './same-person.js';
import { say, type Text } from '../common/i18n/language.js';

/** File metadata returned with a customer; the bytes come from GET /files/:id. */
const CUSTOMER_FILES = {
  photoFile: { select: FILE_SUMMARY },
  passportFile: { select: FILE_SUMMARY },
  meningitisFile: { select: FILE_SUMMARY },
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
  dateOfBirth: true, // an Umrah booking proposes "child" or "infant" from it
  type: true,
  tags: true,
  familyId: true,
  familyRelation: true,
  joined: true,
} as const satisfies Prisma.CustomerSelect;

/**
 * The numbers that identify a person. In one agency each belongs to one
 * customer only (unique indexes `Customer_agencyId_passport_key` and
 * `Customer_agencyId_nin_key`); customers without them are still accepted.
 */
const DOCUMENT_FIELDS = ['passport', 'nin'] as const;
type DocumentField = (typeof DOCUMENT_FIELDS)[number];
/** Cleaned numbers from a DTO: `undefined` or null means "not given", so not checked. */
type DocumentNumbers = Partial<Record<DocumentField, string | null>>;
const DOCUMENT_LABELS: Record<DocumentField, Text> = { passport: PASSPORT_LABEL, nin: NIN_LABEL };

/** The customer already holding a number. */
export type DocumentHolder = { id: string; name: string };

/**
 * The refusal of a number another customer holds. Besides the message, the
 * body names that customer (`duplicate`), so the page can open their file.
 */
function duplicateRefusal(field: DocumentField, value: string, holder: DocumentHolder) {
  const label = DOCUMENT_LABELS[field];
  return new ConflictException({
    statusCode: 409,
    error: 'Conflict',
    message: say(
      `${label()} ${value} مسجل في ملف العميل ${holder.name}`,
      `${label()} ${value} figure déjà dans la fiche de ${holder.name}`,
    ),
    duplicate: { field, ...holder },
  });
}

const missing = () => new NotFoundException(say('العميل غير موجود', 'Client introuvable'));

/** The list the page read; null when it sent none. A customer added without one (an import) has null, which is an empty list. */
const listRead = (base: Record<string, unknown> | undefined, field: string): unknown[] | null => {
  if (!base || !(field in base)) return null;
  const list = base[field] ?? [];
  return Array.isArray(list) ? list : null;
};

/**
 * Tags and notes: what two people added or removed is kept, without a
 * question. Past the limit they are compared like any other field.
 */
function withMergedLists(dto: UpdateCustomerDto, stored: { tags: string[]; followUps: Prisma.JsonValue }): UpdateCustomerDto {
  const merged = { ...dto, base: dto.base && { ...dto.base } };
  const { base } = merged;
  const [tagsRead, notesRead] = [listRead(base, 'tags'), listRead(base, 'followUps')];
  if (dto.tags && base && tagsRead) {
    const tags = mergeList(stored.tags, tagsRead as string[], dto.tags, String);
    if (tags.length <= MAX_TAGS) {
      merged.tags = tags;
      delete base.tags;
    }
  }
  if (dto.followUps && base && notesRead) {
    type Note = NonNullable<UpdateCustomerDto['followUps']>[number];
    const notes = mergeList((stored.followUps ?? []) as unknown as Note[], notesRead as Note[], dto.followUps, (note) => String(note?.id));
    if (notes.length <= MAX_FOLLOW_UPS) {
      merged.followUps = notes;
      delete base.followUps;
    }
  }
  return merged;
}

/** A passport expiring within this many days counts as "expiring soon". */
export const PASSPORT_WARNING_DAYS = 180;

/** Still valid today, and over within that time. */
const endingSoon = (today = businessDate()) => ({ gte: dateOnly(today), lte: dateOnly(addDays(today, PASSPORT_WARNING_DAYS)) });

/** Look-alikes named to a form; staff go through them one by one. */
const MAX_SIMILAR = 5;

@Injectable()
export class CustomersService {
  private readonly logger = new Logger(CustomersService.name);

  constructor(
    private prisma: PrismaService,
    private activityService: ActivityService,
    private filesService: FilesService,
  ) {}

  async create(dto: CreateCustomerDto, agencyId: string, branchId: string | null, userId: string) {
    const customer = await this.save(dto, agencyId, branchId);
    this.activityService
      .logAction(userId, agencyId, branchId, 'عميل جديد', () => say(`تمت إضافة العميل ${customer.name}`, `Client ajouté : ${customer.name}`))
      .catch((error: unknown) => this.logger.warn(`Activity log failed: ${String(error)}`));
    return customer;
  }

  /** Creates a customer without a line in the activity log: an import writes one line for the whole list. */
  async save(dto: CreateCustomerDto, agencyId: string, branchId: string | null) {
    await this.refuseDuplicates(agencyId, dto, null);
    const photo = await this.filesService.prepareLink(agencyId, 'customer_photo', dto.photoFileId, null);
    const passport = await this.filesService.prepareLink(agencyId, 'customer_passport', dto.passportFileId, null);
    const vaccine = await this.filesService.prepareLink(agencyId, 'customer_vaccine', dto.meningitisFileId, null);
    return this.duplicateSafe(agencyId, dto, null, () =>
      this.prisma.$transaction((tx) => tx.customer.create({
        // branchId records the creating user's branch (information only:
        // customers are shared agency-wide).
        data: {
          ...this.toData(dto),
          name: dto.name,
          agencyId,
          branchId,
          photoFileId: photo.value,
          passportFileId: passport.value,
          meningitisFileId: vaccine.value,
        },
        include: CUSTOMER_FILES,
      })),
    );
  }

  /**
   * One page of the agency's customers, newest first, filtered by search and
   * type. A search reads the light fields of all of them: the database cannot
   * compare names without their hamzas and accents (common/search-text.ts).
   */
  async findPage(agencyId: string, query: ListCustomersQueryDto): Promise<Page<unknown>> {
    const ending = query.passport === 'ending';
    const where: Prisma.CustomerWhereInput = { agencyId, ...(query.type ? { type: query.type } : {}), ...(ending && { passportExpiry: endingSoon() }) };
    // id breaks ties, so rows never move between pages.
    const orderBy: Prisma.CustomerOrderByWithRelationInput[] = [ending ? { passportExpiry: 'asc' } : { joined: 'desc' }, { id: 'asc' }];
    if (query.search) {
      const matches = textMatcher(query.search);
      const everyone = await this.prisma.customer.findMany({
        where,
        select: { id: true, name: true, nameLatin: true, phone: true, whatsapp: true, email: true, passport: true, nin: true },
        orderBy,
      });
      const found = everyone.filter((c) => matches([c.name, c.nameLatin, c.email, c.passport, c.nin], [c.phone, c.whatsapp]));
      const { skip, take } = pageArgs(query);
      const items = await this.prisma.customer.findMany({
        where: { agencyId, id: { in: found.slice(skip, skip + take).map(({ id }) => id) } },
        include: CUSTOMER_FILES,
        orderBy,
      });
      return { items, total: found.length, page: query.page, pageSize: query.pageSize };
    }
    const [items, total] = await this.prisma.$transaction([
      this.prisma.customer.findMany({
        where,
        include: CUSTOMER_FILES,
        orderBy,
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
  async stats(agencyId: string) {
    const [total, byType, passportsExpiring] = await this.prisma.$transaction([
      this.prisma.customer.count({ where: { agencyId } }),
      this.prisma.customer.groupBy({ by: ['type'], where: { agencyId }, orderBy: { type: 'asc' }, _count: { _all: true } }),
      this.prisma.customer.count({ where: { agencyId, passportExpiry: endingSoon() } }),
    ]);
    const countOf = (type: string) => {
      const row = byType.find((r) => r.type === type);
      return row && typeof row._count === 'object' ? (row._count._all ?? 0) : 0;
    };
    return { total, vip: countOf('VIP'), corporate: countOf('Corporate'), passportsExpiring };
  }

  /**
   * For the form to warn while typing: who already holds this passport or
   * national number, and who else looks like the same person. `except` is the
   * customer being edited.
   */
  async findMatches(agencyId: string, { except, ...typed }: CustomerMatchQueryDto) {
    const holders = await this.findHolders(agencyId, typed, except);
    const known = [except, holders.passport?.id, holders.nin?.id].filter((id) => typeof id === 'string');
    return { ...holders, similar: await this.findSimilar(agencyId, typed, known) };
  }

  /** Customers with the same name whom neither the birth date nor the phone tells apart, the latest added first. */
  private async findSimilar(agencyId: string, typed: Person, known: string[]) {
    if (!typed.name && !typed.nameLatin) return [];
    const everyone = await this.prisma.customer.findMany({
      where: { agencyId, id: { notIn: known } },
      select: { id: true, name: true, nameLatin: true, phone: true, dateOfBirth: true, passport: true },
      orderBy: [{ joined: 'desc' }, { id: 'asc' }],
    });
    const isSame = samePersonAs(typed);
    return everyone.filter((customer) => isSame({ ...customer, dateOfBirth: dayOf(customer.dateOfBirth) })).slice(0, MAX_SIMILAR);
  }

  private async findHolders(agencyId: string, numbers: DocumentNumbers, except: string | null | undefined) {
    const holders: Record<DocumentField, DocumentHolder | null> = { passport: null, nin: null };
    for (const field of DOCUMENT_FIELDS) {
      const value = numbers[field];
      if (!value) continue;
      holders[field] = await this.prisma.customer.findFirst({
        where: { agencyId, [field]: value, ...(except ? { id: { not: except } } : {}) },
        select: { id: true, name: true },
      });
    }
    return holders;
  }

  /**
   * One customer, with the Umrah trips they travel on (`pilgrims`, whoever
   * pays). Their bookings and payments: GET /finance/customers/:id.
   */
  async findOne(id: string, agencyId: string) {
    const customer = await this.prisma.customer.findFirst({
      where: { id, agencyId },
      include: {
        ...CUSTOMER_FILES,
        pilgrims: {
          select: {
            id: true,
            kind: true,
            roomType: true,
            steps: { where: { step: 'visa' }, select: { state: true } },
            package: { select: { id: true, name: true, departure: true, returnDate: true, status: true } },
          },
          orderBy: [{ package: { departure: { sort: 'desc', nulls: 'last' } } }, { id: 'asc' }],
        },
      },
    });
    if (!customer) throw missing();
    return {
      ...customer,
      // Null: not started.
      pilgrims: customer.pilgrims.map(({ steps: [visa], ...trip }) => ({ ...trip, visa: visa?.state ?? null })),
    };
  }

  /**
   * Changes the fields sent. With `base`, never over a colleague: what they
   * changed meanwhile is refused, and lists are merged (docs/SAVING.md).
   */
  async update(id: string, dto: UpdateCustomerDto, user: AuthUser) {
    const { agencyId } = user;
    const existing = await this.findStored(id, agencyId);
    await this.refuseDuplicates(agencyId, dto, id);
    const photo = await this.filesService.prepareLink(agencyId, 'customer_photo', dto.photoFileId, existing.photoFileId);
    const passport = await this.filesService.prepareLink(agencyId, 'customer_passport', dto.passportFileId, existing.passportFileId);
    const vaccine = await this.filesService.prepareLink(agencyId, 'customer_vaccine', dto.meningitisFileId, existing.meningitisFileId);
    const { before, customer } = await this.duplicateSafe(agencyId, dto, id, () =>
      this.prisma.$transaction(async (tx) => {
        const stored = await this.lock(tx, id, agencyId);
        const changes = withMergedLists(dto, stored);
        await assertUnchanged(tx, user, id, changes, stored);
        // Taking someone off the blacklist is accepting them: anyone may put them on it.
        if (isBanned(stored) && changes.tags && !isBanned({ tags: changes.tags })) assertRight(user, 'banned.accept');
        const updated = await tx.customer.update({
          where: { id },
          data: {
            ...this.toData(changes, stored.passportRenewing),
            name: dto.name,
            photoFileId: photo.value,
            passportFileId: passport.value,
            meningitisFileId: vaccine.value,
          },
          include: CUSTOMER_FILES,
        });
        await noteEdit(tx, user, id, changes, stored, updated);
        return { before: stored, customer: updated };
      }),
    );
    if (isBanned(before) !== isBanned(customer)) this.logBan(user, customer);
    // Those of the record under the lock: a scan added meanwhile is not the one replaced here.
    await this.filesService.discard([
      replacedFile(photo.value, before.photoFileId),
      replacedFile(passport.value, before.passportFileId),
      replacedFile(vaccine.value, before.meningitisFileId),
    ]);
    return customer;
  }

  /**
   * Deletes a customer who has no history. One with bookings, payments or
   * Umrah places is refused (409), so money and travel records always keep
   * their customer (decided in step 14).
   */
  async remove(id: string, agencyId: string) {
    const existing = await this.findStored(id, agencyId);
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
    // Passport and vaccine scans are personal data: they go with the customer.
    await this.filesService.discard([existing.photoFileId, existing.passportFileId, existing.meningitisFileId]);
    return deleted;
  }

  // ---------------------------------------------------------------------------

  private logBan({ userId, agencyId, branchId }: AuthUser, customer: { name: string; tags: string[] }) {
    this.activityService
      .logAction(userId, agencyId, branchId, 'القائمة السوداء', () =>
        isBanned(customer)
          ? say(`أضيف العميل ${customer.name} إلى القائمة السوداء`, `${customer.name} ajouté à la liste noire`)
          : say(`أزيل العميل ${customer.name} من القائمة السوداء`, `${customer.name} retiré de la liste noire`),
      )
      .catch((error: unknown) => this.logger.warn(`Activity log failed: ${String(error)}`));
  }

  /** Refuses (409, naming the holder) a passport or national number another customer of the agency holds. */
  private async refuseDuplicates(agencyId: string, numbers: DocumentNumbers, except: string | null) {
    const holders = await this.findHolders(agencyId, numbers, except);
    for (const field of DOCUMENT_FIELDS) {
      const holder = holders[field];
      if (holder) throw duplicateRefusal(field, numbers[field]!, holder);
    }
  }

  /**
   * Runs a write that the check above already allowed. If another save took
   * the same number in between, the unique index refuses it (P2002): the
   * check then names the new holder, instead of an error 500.
   */
  private async duplicateSafe<T>(agencyId: string, numbers: DocumentNumbers, except: string | null, write: () => Promise<T>) {
    try {
      return await write();
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        await this.refuseDuplicates(agencyId, numbers, except);
      }
      throw error;
    }
  }

  /** The customer, held until the transaction ends: two people's changes are applied one after the other. */
  private async lock(tx: Prisma.TransactionClient, id: string, agencyId: string) {
    await tx.$queryRaw`SELECT "id" FROM "Customer" WHERE "id" = ${id} AND "agencyId" = ${agencyId} FOR UPDATE`;
    const found = await tx.customer.findFirst({ where: { id, agencyId }, include: CUSTOMER_FILES });
    if (!found) throw missing();
    return found;
  }

  /** The file links of a customer. 404 if not in this agency (also for other agencies' ids). */
  private async findStored(id: string, agencyId: string) {
    const found = await this.prisma.customer.findFirst({
      where: { id, agencyId },
      select: { photoFileId: true, passportFileId: true, meningitisFileId: true },
    });
    if (!found) throw missing();
    return found;
  }

  /**
   * Maps a validated DTO to Prisma data. Every column is listed explicitly,
   * so a field added to the DTO by mistake can never reach the database.
   * `undefined` values are ignored by Prisma (field left unchanged).
   * `wasRenewing`: the passport's renewal mark before this change.
   */
  private toData(dto: UpdateCustomerDto, wasRenewing = false) {
    const renewing = dto.passportRenewing ?? wasRenewing;
    return {
      nameLatin: dto.nameLatin,
      firstName: dto.firstName,
      lastName: dto.lastName,
      firstNameLatin: dto.firstNameLatin,
      lastNameLatin: dto.lastNameLatin,
      fatherName: dto.fatherName,
      fatherNameLatin: dto.fatherNameLatin,
      grandfatherName: dto.grandfatherName,
      grandfatherNameLatin: dto.grandfatherNameLatin,
      profession: dto.profession,
      phone: dto.phone,
      whatsapp: dto.whatsapp,
      email: dto.email,
      contactName: dto.contactName,
      contactPhone: dto.contactPhone,
      type: dto.type,
      tags: dto.tags,
      gender: dto.gender,
      address: dto.address,
      commune: dto.commune,
      wilaya: dto.wilaya,
      bloodType: dto.bloodType,
      nationality: dto.nationality,
      dateOfBirth: dateOnly(dto.dateOfBirth),
      placeOfBirth: dto.placeOfBirth,
      nin: dto.nin,
      passport: dto.passport,
      passportIssue: dateOnly(dto.passportIssue),
      passportExpiry: dateOnly(dto.passportExpiry),
      passportRenewing: dto.passportRenewing,
      // The day the new passport is expected goes with the mark.
      passportExpected: renewing ? dateOnly(dto.passportExpected) : null,
      mahramName: dto.mahramName,
      mahramRelation: dto.mahramRelation,
      meningitisDate: dateOnly(dto.meningitisDate),
      meningitisType: dto.meningitisType,
      healthIssues: dto.healthIssues,
      notes: dto.notes,
      familyId: dto.familyId,
      familyRelation: dto.familyRelation,
      // Plain objects for the JSON column (not class instances).
      followUps: dto.followUps?.map(({ id, text, date, isDone }) => ({ id, text, date, isDone })),
    } satisfies Prisma.CustomerUpdateInput;
  }
}
