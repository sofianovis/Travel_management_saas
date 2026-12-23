import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ActivityService } from '../activity/activity.service.js';
import type { AuthUser } from '../common/auth/auth-user.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { describeChanges, moneyChange, textChange } from '../common/changes.js';
import { money, ZERO } from '../common/money.js';
import { dateOnly, endsBeforeStart } from '../common/dates.js';
import { pageArgs, type Page } from '../common/pagination.js';
import { CreatePackageDto, ListPackagesQueryDto, UmrahStayDto, UpdatePackageDto } from './dto/umrah.dto.js';
import { BOOKING_INCLUDE, PILGRIM_INCLUDE, bookingView, pilgrimView } from './umrah-view.js';
import { dayProblem, hasHaram, stayProblem } from './umrah-offer.js';
import { takesSeat } from './umrah-rules.js';
import { isSeason, proposedSeason } from './umrah-season.js';
import { agencyRules } from './umrah-agency.js';
import { bookingTerms, describeTerms, normalizeTerms, readTerms, termsColumn } from './umrah-terms.js';
import { later, say, type Text } from '../common/i18n/language.js';

/** Bookings money was recorded on, even if all of it was refunded since. */
const EVER_PAID = { OR: [{ ledgerEntries: { some: {} } }, { paidAmount: { gt: 0 } }] } as const satisfies Prisma.UmrahBookingWhereInput;

/** The database's side of `takesSeat`: an infant has a line in the manifest, not a seat. */
const INFANTS = { kind: 'infant' } as const satisfies Prisma.PilgrimWhereInput;
const SEATED = { where: { NOT: INFANTS } } as const;

const WITH_SEATS = {
  _count: { select: { pilgrims: SEATED } },
  pilgrims: { where: INFANTS, select: { id: true } },
} as const satisfies Prisma.UmrahPackageInclude;
/** What every view of a package shows: its counts and its hotel stays. */
const PACKAGE_INCLUDE = {
  _count: { select: { pilgrims: SEATED, bookings: { where: EVER_PAID } } },
  pilgrims: { where: INFANTS, select: { id: true } },
  stays: { omit: { packageId: true, position: true }, orderBy: { position: 'asc' } },
} as const satisfies Prisma.UmrahPackageInclude;

/** `booked`: seats taken; `infants`: those who travel without one. */
const withSeats = <T extends { _count: { pilgrims: number }; pilgrims: unknown[] }>({ _count, pilgrims, ...pkg }: T) => ({
  ...pkg,
  booked: _count.pilgrims,
  infants: pilgrims.length,
});

/**
 * A package as the API returns it, with its seats and `everPaid`: money was
 * recorded on it, so it is closed, never deleted.
 */
const packageView = <T extends { _count: { pilgrims: number; bookings: number }; pilgrims: unknown[] }>(pkg: T) => ({
  ...withSeats(pkg),
  everPaid: pkg._count.bookings > 0,
});

/** Prices and costs: a change of one is recorded in the activity log, with the old value. */
const LOGGED_MONEY = {
  priceQuint: later('سعر الخماسية', 'prix en quintuple'),
  priceQuad: later('سعر الرباعية', 'prix en quadruple'),
  priceTriple: later('سعر الثلاثية', 'prix en triple'),
  priceDouble: later('سعر الثنائية', 'prix en double'),
  priceSingle: later('سعر الفردية', 'prix en individuelle'),
  priceChildBed: later('سعر الطفل بسرير', 'prix enfant avec lit'),
  priceChildNoBed: later('سعر الطفل بدون سرير', 'prix enfant sans lit'),
  priceInfant: later('سعر الرضيع', 'prix bébé'),
  costFlight: later('تكلفة الطيران', 'coût du vol'),
  costFlightInfant: later('تكلفة طيران الرضيع', 'coût du vol bébé'),
  costVisa: later('تكلفة التأشيرة', 'coût du visa'),
  costHotelQuint: later('تكلفة الفندق في الخماسية', 'coût de l’hôtel en quintuple'),
  costHotelQuad: later('تكلفة الفندق في الرباعية', 'coût de l’hôtel en quadruple'),
  costHotelTriple: later('تكلفة الفندق في الثلاثية', 'coût de l’hôtel en triple'),
  costHotelDouble: later('تكلفة الفندق في الثنائية', 'coût de l’hôtel en double'),
  costHotelSingle: later('تكلفة الفندق في الفردية', 'coût de l’hôtel en individuelle'),
} as const satisfies Partial<Record<keyof Prisma.UmrahPackageUncheckedUpdateInput, Text>>;
const MONEY_FIELDS = Object.keys(LOGGED_MONEY) as Array<keyof typeof LOGGED_MONEY>;
const TERMS_LABEL = later('شروط الدفع والإلغاء', 'conditions de paiement et d’annulation');

/** Umrah packages: the trips an agency sells. Bookings are in UmrahBookingsService. */
@Injectable()
export class UmrahPackagesService {
  constructor(
    private prisma: PrismaService,
    private activityService: ActivityService,
  ) {}

  /** `branchId`: the creating user's branch, recorded for information (packages are agency-wide). */
  async create(dto: CreatePackageDto, agencyId: string, branchId: string | null) {
    const trip = { departure: dateOnly(dto.departure), returnDate: dateOnly(dto.returnDate) };
    this.assertDates(trip);
    this.assertFits(stayProblem(trip, (dto.stays ?? []).map(stayData)));
    this.assertFits(dayProblem(trip, dto.days ?? []));
    const terms = dto.terms === undefined ? (await agencyRules(this.prisma, agencyId)).terms : normalizeTerms(dto.terms);
    const pkg = await this.prisma.umrahPackage.create({
      data: {
        ...this.toData(dto),
        name: dto.name,
        season: dto.season ?? this.seasonFor(dto.departure),
        terms: termsColumn(terms),
        stays: { create: (dto.stays ?? []).map(stayData) },
        days: { create: (dto.days ?? []).map(({ day, details }) => ({ day, details })) },
        agencyId,
        branchId,
      },
      include: PACKAGE_INCLUDE,
    });
    return packageView(pkg);
  }

  /** One page of packages, latest departure first unless another order is asked for. */
  async findPage(agencyId: string, query: ListPackagesQueryDto): Promise<Page<unknown>> {
    const where: Prisma.UmrahPackageWhereInput = { agencyId, status: query.status, season: query.season };
    if (query.search) {
      const contains = { contains: query.search, mode: 'insensitive' as const };
      where.OR = [
        ...(['name', 'flight', 'guideName'] as const).map((field) => ({ [field]: contains })),
        { stays: { some: { OR: [{ hotel: contains }, { otherCity: contains }] } } },
        { bookings: { some: { OR: [{ reference: contains }, { customer: { name: contains } }] } } },
        { pilgrims: { some: { customer: { OR: [{ name: contains }, { nameLatin: contains }, { passport: contains }] } } } },
      ];
    }
    const direction = query.direction ?? 'desc';
    const [items, total] = await this.prisma.$transaction([
      this.prisma.umrahPackage.findMany({
        where,
        include: PACKAGE_INCLUDE,
        omit: { included: true, excluded: true, terms: true }, // on the package's own page
        orderBy: [
          // Packages with no date yet go last either way; id breaks ties, so rows never move between pages.
          query.sort === 'name' ? { name: direction } : { departure: { sort: direction, nulls: 'last' } },
          { id: 'asc' },
        ],
        ...pageArgs(query),
      }),
      this.prisma.umrahPackage.count({ where }),
    ]);
    return { items: items.map(packageView), total, page: query.page, pageSize: query.pageSize };
  }

  /** Every package, light fields only, latest departure first. */
  async findSummary(agencyId: string) {
    const packages = await this.prisma.umrahPackage.findMany({
      where: { agencyId },
      select: { id: true, name: true, status: true, departure: true, capacity: true, ...WITH_SEATS },
      orderBy: [{ departure: { sort: 'desc', nulls: 'last' } }, { id: 'asc' }],
    });
    return packages.map(withSeats);
  }

  /** The seasons the agency has packages in, latest first. */
  async findSeasons(agencyId: string): Promise<number[]> {
    const packages = await this.prisma.umrahPackage.findMany({
      where: { agencyId },
      distinct: ['season'],
      select: { season: true },
      orderBy: { season: 'desc' },
    });
    return packages.map(({ season }) => season);
  }

  /**
   * The numbers on top of the page, for one season or all of them: everyone
   * registered, infants included. Free seats count open packages only.
   */
  async stats(agencyId: string, season?: number) {
    const [open, pilgrims, balance] = await this.prisma.$transaction([
      this.prisma.umrahPackage.findMany({ where: { agencyId, season, status: 'open' }, select: { capacity: true, ...WITH_SEATS } }),
      this.prisma.pilgrim.aggregate({ where: { package: { agencyId, season } }, _count: true, _sum: { price: true } }),
      this.prisma.umrahBooking.aggregate({ where: { agencyId, package: { season } }, _sum: { paidAmount: true, cancellationFees: true } }),
    ]);
    return {
      open: open.length,
      pilgrims: pilgrims._count,
      freeSeats: open.reduce((sum, p) => sum + Math.max(p.capacity - p._count.pilgrims, 0), 0),
      outstanding: money(pilgrims._sum.price ?? ZERO).plus(balance._sum.cancellationFees ?? ZERO).minus(balance._sum.paidAmount ?? ZERO),
    };
  }

  /** The package with its programme and terms, its bookings (balances) and its manifest, both in booking order. */
  async findOne(id: string, agencyId: string) {
    const rules = await agencyRules(this.prisma, agencyId);
    const pkg = await this.prisma.umrahPackage.findFirst({
      where: { id, agencyId },
      include: {
        ...PACKAGE_INCLUDE,
        days: { select: { day: true, details: true }, orderBy: { day: 'asc' } },
        bookings: { include: BOOKING_INCLUDE, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
        pilgrims: { include: PILGRIM_INCLUDE, orderBy: [{ booking: { createdAt: 'asc' } }, { customer: { name: 'asc' } }, { id: 'asc' }] },
      },
    });
    if (!pkg) throw new NotFoundException(say('البرنامج غير موجود', 'Programme introuvable'));
    const { bookings, ...rest } = pkg;
    const infants = pkg.pilgrims.filter((p) => !takesSeat(p.kind));
    return {
      ...packageView({ ...rest, pilgrims: infants }),
      terms: bookingTerms(null, pkg.terms, rules),
      bookings: bookings.map((booking) => bookingView(booking, rules)),
      pilgrims: pkg.pilgrims.map(pilgrimView),
    };
  }

  /**
   * Edits the package. New prices, costs and terms are recorded in the
   * activity log with the old ones. Bookings made under other terms keep them.
   */
  async update(id: string, dto: UpdatePackageDto, user: AuthUser) {
    const { agencyId } = user;
    const { before, pkg } = await this.prisma.$transaction(async (tx) => {
      // Locked: a booking made meanwhile could otherwise exceed a lowered capacity.
      const existing = await lockPackage(tx, id, agencyId);
      const trip = {
        departure: dto.departure !== undefined ? dateOnly(dto.departure) : existing.departure,
        returnDate: dto.returnDate !== undefined ? dateOnly(dto.returnDate) : existing.returnDate,
      };
      this.assertDates(trip);
      const stays = await tx.umrahStay.findMany({ where: { packageId: id }, orderBy: { position: 'asc' } });
      // The stored stays must also follow new trip dates.
      if (dto.stays || dto.departure !== undefined || dto.returnDate !== undefined) {
        this.assertFits(stayProblem(trip, dto.stays?.map(stayData) ?? stays));
      }
      // Days are only checked when they are sent: a shorter trip keeps them, and the page points at those after the return.
      if (dto.days) this.assertFits(dayProblem(trip, dto.days));
      if (dto.capacity !== undefined && dto.capacity < existing.booked) {
        throw new BadRequestException(say(
          `السعة لا يمكن أن تكون أقل من عدد المقاعد المحجوزة (${existing.booked})`,
          `Le nombre de places ne peut pas être inférieur au nombre de places prises (${existing.booked})`,
        ));
      }
      const updated = await tx.umrahPackage.update({
        where: { id },
        data: {
          ...this.toData(dto),
          name: dto.name,
          season: dto.season,
          terms: dto.terms === undefined ? undefined : termsColumn(normalizeTerms(dto.terms)),
          stays: dto.stays && stayChanges(dto.stays, stays.map((stay) => stay.id)),
          days: dto.days && { deleteMany: {}, create: dto.days.map(({ day, details }) => ({ day, details })) },
        },
        include: PACKAGE_INCLUDE,
      });
      return { before: existing, pkg: updated };
    });
    const prices = describeChanges(pkg.name, MONEY_FIELDS.map((field) => moneyChange(LOGGED_MONEY[field], before[field], pkg[field])));
    if (prices) this.activityService.record(user, 'تعديل أسعار برنامج', prices);
    const inWords = (terms: Prisma.JsonValue) => () => describeTerms(readTerms(terms)) ?? '';
    const terms = describeChanges(pkg.name, [textChange(TERMS_LABEL, inWords(before.terms), inWords(pkg.terms))]);
    if (terms) this.activityService.record(user, 'تعديل شروط برنامج', terms);
    return packageView(pkg);
  }

  /**
   * Only a package with no pilgrims that never had money on it can be deleted;
   * the others are closed and stay in the history (decided 2026-12-20; the
   * database refuses too).
   */
  async remove(id: string, user: AuthUser) {
    const pkg = await this.prisma.$transaction(async (tx) => {
      const { name, booked, infants } = await lockPackage(tx, id, user.agencyId);
      const registered = booked + infants;
      if (registered > 0) {
        throw new ConflictException(say(
          `لا يمكن حذف برنامج فيه معتمرون (${registered}): ألغِ حجوزاتهم أولاً`,
          `Un programme qui a des pèlerins (${registered}) ne peut pas être supprimé : annulez d’abord leurs réservations`,
        ));
      }
      const paid = await tx.umrahBooking.count({ where: { packageId: id, ...EVER_PAID } });
      if (paid > 0) throw new ConflictException(say(
        `سُجّلت مدفوعات على حجوزات في هذا البرنامج (${paid})، فلا يمكن حذفه: أغلقه ليبقى في السجل`,
        `Des paiements ont été enregistrés sur des réservations de ce programme (${paid}) : il ne peut pas être supprimé. Fermez-le, il restera dans l’historique`,
      ));
      await tx.umrahPackage.delete({ where: { id } });
      return { name };
    });
    this.activityService.record(user, 'حذف برنامج', pkg.name);
    return { success: true };
  }

  // ---------------------------------------------------------------------------

  private assertDates({ departure, returnDate }: { departure?: Date | null; returnDate?: Date | null }) {
    if (endsBeforeStart(departure, returnDate)) {
      throw new BadRequestException(say('تاريخ العودة لا يمكن أن يسبق تاريخ الانطلاق', 'La date de retour ne peut pas précéder la date de départ'));
    }
  }

  /** Refuses what umrah-offer.ts found wrong, in its words. */
  private assertFits(problem: string | null) {
    if (problem) throw new BadRequestException(problem);
  }

  /** The season proposed for a departure; a date centuries away is a typing error. */
  private seasonFor(departure?: string | null): number {
    const season = proposedSeason(departure);
    if (!isSeason(season)) throw new BadRequestException(say('تحقق من تاريخ الذهاب', 'Vérifiez la date de départ'));
    return season;
  }

  /** Optional columns, listed explicitly. `undefined` leaves a field unchanged. */
  private toData(dto: UpdatePackageDto) {
    return {
      status: dto.status,
      flight: dto.flight,
      departure: dateOnly(dto.departure),
      departureTime: dto.departureTime,
      departurePort: dto.departurePort,
      returnDate: dateOnly(dto.returnDate),
      returnTime: dto.returnTime,
      arrivalPort: dto.arrivalPort,
      guideName: dto.guideName,
      included: dto.included,
      excluded: dto.excluded,
      capacity: dto.capacity,
      priceQuint: dto.priceQuint,
      priceQuad: dto.priceQuad,
      priceTriple: dto.priceTriple,
      priceDouble: dto.priceDouble,
      priceSingle: dto.priceSingle,
      priceChildBed: dto.priceChildBed,
      priceChildNoBed: dto.priceChildNoBed,
      priceInfant: dto.priceInfant,
      costFlight: dto.costFlight,
      costFlightInfant: dto.costFlightInfant,
      costVisa: dto.costVisa,
      costHotelQuint: dto.costHotelQuint,
      costHotelQuad: dto.costHotelQuad,
      costHotelTriple: dto.costHotelTriple,
      costHotelDouble: dto.costHotelDouble,
      costHotelSingle: dto.costHotelSingle,
    } satisfies Prisma.UmrahPackageUncheckedUpdateInput;
  }
}

/** A stay's columns, at its place in the trip. What does not apply to its city is dropped. */
const stayData = (stay: UmrahStayDto, position: number) => ({
  position,
  city: stay.city,
  otherCity: stay.city === 'other' ? stay.otherCity : null,
  hotel: stay.hotel ?? null,
  arrival: dateOnly(stay.arrival ?? null),
  nights: stay.nights ?? null,
  distance: hasHaram(stay.city) ? (stay.distance ?? null) : null,
  meals: stay.meals ?? null,
});

/**
 * Stays keep their id from one edit to the next: rooms will be arranged for
 * each of them (piece 7). An id the package does not have (removed meanwhile
 * by a colleague, or sent twice) makes a new stay.
 */
function stayChanges(stays: UmrahStayDto[], storedIds: string[]) {
  const free = new Set(storedIds);
  const rows = stays.map((stay, position) => ({ id: stay.id && free.delete(stay.id) ? stay.id : null, data: stayData(stay, position) }));
  return {
    deleteMany: { id: { in: [...free] } },
    update: rows.flatMap(({ id, data }) => (id ? [{ where: { id }, data }] : [])),
    create: rows.flatMap(({ id, data }) => (id ? [] : [data])),
  } satisfies Prisma.UmrahStayUncheckedUpdateManyWithoutPackageNestedInput;
}

/**
 * Locks the package row for the rest of the transaction, so two bookings
 * cannot both take the last seats or beds, and returns it with its seats
 * taken. 404 for a missing package and for another agency's alike.
 */
export async function lockPackage(tx: Prisma.TransactionClient, id: string, agencyId: string) {
  const locked = await tx.$queryRaw<unknown[]>`
    SELECT "id" FROM "UmrahPackage" WHERE "id" = ${id} AND "agencyId" = ${agencyId} FOR UPDATE`;
  if (locked.length === 0) throw new NotFoundException(say('البرنامج غير موجود', 'Programme introuvable'));
  return withSeats(await tx.umrahPackage.findUniqueOrThrow({ where: { id }, include: WITH_SEATS }));
}
