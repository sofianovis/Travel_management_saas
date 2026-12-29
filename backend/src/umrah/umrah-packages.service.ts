import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ActivityService } from '../activity/activity.service.js';
import type { AuthUser } from '../common/auth/auth-user.js';
import { assertUnchanged, noteEdit } from '../common/saving/record-edits.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { describeChanges, moneyChange, textChange } from '../common/changes.js';
import { money, ZERO, type MoneyInput } from '../common/money.js';
import { dateOnly, endsBeforeStart, today } from '../common/dates.js';
import { pageArgs, type Page } from '../common/pagination.js';
import { CreatePackageDto, ListPackagesQueryDto, UmrahStayDto, UpdatePackageDto } from './dto/umrah.dto.js';
import { BOOKING_INCLUDE, PILGRIM_INCLUDE, PILGRIM_ORDER, ROOM_SELECT, bookingView, pilgrimView, roomView } from './umrah-view.js';
import { dayProblem, hasHaram, stayProblem } from './umrah-offer.js';
import { takesSeat } from './umrah-rules.js';
import { freeOnFlight, totalFreeSeats, tripOf } from './umrah-flights.js';
import {
  FLIGHT_SEATS_SELECT,
  FLIGHT_SELECT,
  SEATED,
  WITH_SEATS,
  flightSeats,
  lockFlights,
  lockPackage,
  readFlight,
  withFlight,
  withSeats,
  type FlightOnProgramme,
} from './umrah-seats.js';
import { nextDepartureFirst, partsOfPage } from './umrah-package-order.js';
import { isSeason, proposedSeason } from './umrah-season.js';
import { agencyRules } from './umrah-agency.js';
import { bookingTerms, describeTerms, normalizeTerms, readTerms, termsColumn } from './umrah-terms.js';
import { later, say, type Text } from '../common/i18n/language.js';

/** Bookings money was recorded on, even if all of it was refunded since. */
const EVER_PAID = { OR: [{ ledgerEntries: { some: {} } }, { paidAmount: { gt: 0 } }] } as const satisfies Prisma.UmrahBookingWhereInput;

/** What every view of a package shows: its counts, its flight and its hotel stays. */
const PACKAGE_INCLUDE = {
  ...WITH_SEATS,
  _count: { select: { pilgrims: SEATED, bookings: { where: EVER_PAID } } },
  flight: { select: FLIGHT_SELECT },
  stays: { omit: { packageId: true, position: true }, orderBy: { position: 'asc' } },
} as const satisfies Prisma.UmrahPackageInclude;

const SHOWN_DAYS = { select: { day: true, details: true }, orderBy: { day: 'asc' } } as const;

type PackageRow = Prisma.UmrahPackageGetPayload<{ include: typeof PACKAGE_INCLUDE }>;
type SeatsAndFlight = Pick<PackageRow, 'capacity' | 'flight' | 'pilgrims' | '_count'>;

/**
 * A package as the API returns it, with its seats, its flight and `everPaid`:
 * money was recorded on it, so it is closed, never deleted.
 */
const packageView = <T extends SeatsAndFlight>(pkg: T) => ({
  ...withFlight(withSeats(pkg)),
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
    const terms = dto.terms === undefined ? (await agencyRules(this.prisma, agencyId)).terms : normalizeTerms(dto.terms);
    const pkg = await this.prisma.$transaction(async (tx) => {
      // Locked: a change of the flight's dates meanwhile would not reach a programme not there yet.
      await lockFlights(tx, agencyId, [dto.flightId]);
      const trip = dto.flightId ? tripOf(await readFlight(tx, dto.flightId)) : typedTrip(dto);
      this.assertDates(trip);
      this.assertFits(stayProblem(trip, (dto.stays ?? []).map(stayData)));
      this.assertFits(dayProblem(trip, dto.days ?? []));
      return tx.umrahPackage.create({
        data: {
          ...this.toData(dto),
          ...trip,
          name: dto.name,
          season: dto.season ?? this.seasonFor(trip.departure),
          terms: termsColumn(terms),
          stays: { create: (dto.stays ?? []).map(stayData) },
          days: { create: (dto.days ?? []).map(({ day, details }) => ({ day, details })) },
          agencyId,
          branchId,
        },
        include: PACKAGE_INCLUDE,
      });
    });
    return packageView(pkg);
  }

  /** One page of packages, the next departure first unless another order is asked for. */
  async findPage(agencyId: string, query: ListPackagesQueryDto): Promise<Page<unknown>> {
    const where: Prisma.UmrahPackageWhereInput = { agencyId, status: query.status, season: query.season };
    if (query.search) {
      const contains = { contains: query.search, mode: 'insensitive' as const };
      where.OR = [
        ...(['name', 'airline', 'guideName'] as const).map((field) => ({ [field]: contains })),
        { flight: { legs: { some: { OR: [{ number: contains }, { airline: contains }] } } } },
        { stays: { some: { OR: [{ hotel: contains }, { otherCity: contains }] } } },
        { bookings: { some: { OR: [{ reference: contains }, { customer: { name: contains } }] } } },
        { pilgrims: { some: { customer: { OR: [{ name: contains }, { nameLatin: contains }, { passport: contains }] } } } },
      ];
    }
    const read = { include: PACKAGE_INCLUDE, omit: { included: true, excluded: true, terms: true } } as const; // left out: they are on the package's own page
    const page = (items: Parameters<typeof packageView>[0][], total: number) => ({
      items: items.map(packageView), total, page: query.page, pageSize: query.pageSize,
    });
    if ((query.sort ?? 'next') === 'next') {
      const lists = nextDepartureFirst(today()).map((list) => ({ ...list, where: { AND: [where, list.where] } }));
      const counts = await this.prisma.$transaction(lists.map((list) => this.prisma.umrahPackage.count({ where: list.where })));
      const parts = partsOfPage(counts, pageArgs(query));
      const items = await this.prisma.$transaction(
        lists.flatMap((list, i) => (parts[i].take > 0 ? [this.prisma.umrahPackage.findMany({ ...list, ...parts[i], ...read })] : [])),
      );
      return page(items.flat(), counts.reduce((sum, count) => sum + count, 0));
    }
    const direction = query.direction ?? 'desc';
    const [items, total] = await this.prisma.$transaction([
      this.prisma.umrahPackage.findMany({
        where,
        ...read,
        orderBy: [
          // Packages with no date yet go last either way; id breaks ties, so rows never move between pages.
          query.sort === 'name' ? { name: direction } : { departure: { sort: direction, nulls: 'last' } },
          { id: 'asc' },
        ],
        ...pageArgs(query),
      }),
      this.prisma.umrahPackage.count({ where }),
    ]);
    return page(items, total);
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

  /** The seasons the agency has packages or flights in, latest first. */
  async findSeasons(agencyId: string): Promise<number[]> {
    const used = { where: { agencyId }, distinct: ['season' as const], select: { season: true } };
    const rows = await Promise.all([this.prisma.umrahPackage.findMany(used), this.prisma.umrahFlight.findMany(used)]);
    return [...new Set(rows.flat().map(({ season }) => season))].sort((a, b) => b - a);
  }

  /**
   * The numbers on top of the page, for one season or all of them: everyone
   * registered, infants included. Free seats count open packages only, and
   * those of a plane they share once.
   */
  async stats(agencyId: string, season?: number) {
    const [open, pilgrims, balance] = await this.prisma.$transaction([
      this.prisma.umrahPackage.findMany({ where: { agencyId, season, status: 'open' }, select: { capacity: true, ...WITH_SEATS, flight: { select: FLIGHT_SEATS_SELECT } } }),
      this.prisma.pilgrim.aggregate({ where: { package: { agencyId, season } }, _count: true, _sum: { price: true } }),
      this.prisma.umrahBooking.aggregate({ where: { agencyId, package: { season } }, _sum: { paidAmount: true, cancellationFees: true } }),
    ]);
    return {
      open: open.length,
      pilgrims: pilgrims._count,
      freeSeats: totalFreeSeats(open.map(({ flight, ...pkg }) => ({ ...withSeats(pkg), flight: flight && flightSeats(flight) }))),
      outstanding: money(pilgrims._sum.price ?? ZERO).plus(balance._sum.cancellationFees ?? ZERO).minus(balance._sum.paidAmount ?? ZERO),
    };
  }

  /** The package with its programme and terms, its bookings (balances) and its manifest, both in booking order, and the rooms of its hotels. */
  async findOne(id: string, agencyId: string) {
    const rules = await agencyRules(this.prisma, agencyId);
    const pkg = await this.prisma.umrahPackage.findFirst({
      where: { id, agencyId },
      include: {
        ...PACKAGE_INCLUDE,
        stays: { ...PACKAGE_INCLUDE.stays, include: { rooms: { select: ROOM_SELECT, orderBy: { position: 'asc' } } } },
        days: SHOWN_DAYS,
        bookings: { include: BOOKING_INCLUDE, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
        pilgrims: { include: PILGRIM_INCLUDE, orderBy: PILGRIM_ORDER },
      },
    });
    if (!pkg) throw new NotFoundException(say('البرنامج غير موجود', 'Programme introuvable'));
    const { bookings, stays, ...rest } = pkg;
    const infants = pkg.pilgrims.filter((p) => !takesSeat(p.kind));
    return {
      ...packageView({ ...rest, pilgrims: infants }),
      stays: stays.map(({ rooms: _rooms, ...stay }) => stay),
      rooms: stays.flatMap(({ rooms }) => rooms.map(roomView)),
      terms: bookingTerms(null, pkg.terms, rules),
      bookings: bookings.map((booking) => bookingView(booking, rules)),
      pilgrims: pkg.pilgrims.map(pilgrimView),
    };
  }

  /**
   * Edits the package. New prices, costs and terms are recorded in the
   * activity log with the old ones. Bookings made under other terms keep them.
   * With `base`, never over a colleague's change (docs/SAVING.md).
   */
  async update(id: string, dto: UpdatePackageDto, user: AuthUser) {
    const { agencyId } = user;
    const { before, pkg } = await this.prisma.$transaction(async (tx) => {
      // Locked: a booking made meanwhile could otherwise exceed a lowered capacity.
      const existing = await lockPackage(tx, id, agencyId, dto.flightId);
      const shown = await this.asShown(tx, existing);
      const sent = { ...dto, terms: dto.terms === undefined ? undefined : normalizeTerms(dto.terms) };
      await assertUnchanged(tx, user, id, sent, shown);
      const changes = await this.tripChanges(tx, dto, existing);
      const trip = {
        departure: changes.departure !== undefined ? changes.departure : existing.departure,
        returnDate: changes.returnDate !== undefined ? changes.returnDate : existing.returnDate,
      };
      this.assertDates(trip);
      // On sale already: this edit may not take away what that needs, even from a page that still shows a draft.
      // One that never had it (opened before the rule) can still be edited.
      const staysOpen = dto.status === undefined && existing.status === 'open' && mayBeOnSale(existing);
      if (dto.status === 'open' || staysOpen) this.assertOnSale({ ...existing, ...pricesOf(dto), departure: trip.departure });
      const stays = await tx.umrahStay.findMany({
        where: { packageId: id },
        orderBy: { position: 'asc' },
        include: { rooms: { where: { places: { some: {} } }, select: { id: true } } },
      });
      // The stored stays must also follow new trip dates.
      if (dto.stays || changes.departure !== undefined || changes.returnDate !== undefined) {
        this.assertFits(stayProblem(trip, dto.stays?.map(stayData) ?? stays));
      }
      if (dto.stays) this.assertNobodyLosesRoom(stays, dto.stays);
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
          ...changes,
          name: dto.name,
          season: dto.season,
          terms: sent.terms === undefined ? undefined : termsColumn(sent.terms),
          stays: dto.stays && stayChanges(dto.stays, stays.map((stay) => stay.id)),
          days: dto.days && { deleteMany: {}, create: dto.days.map(({ day, details }) => ({ day, details })) },
        },
        include: PACKAGE_INCLUDE,
      });
      await noteEdit(tx, user, id, sent, shown, await this.asShown(tx, updated));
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

  /** A programme with what its edit windows show: hotels, days, and terms without the agency's rules. */
  private async asShown<T extends { id: string; terms: Prisma.JsonValue }>(tx: Prisma.TransactionClient, pkg: T) {
    const [stays, days] = [
      await tx.umrahStay.findMany({ where: { packageId: pkg.id }, ...PACKAGE_INCLUDE.stays }),
      await tx.umrahDay.findMany({ where: { packageId: pkg.id }, ...SHOWN_DAYS }),
    ];
    return { ...pkg, stays, days, terms: readTerms(pkg.terms) };
  }

  /**
   * The trip columns an edit writes. A programme that stays on its flight
   * already has the flight's: dates typed for it are ignored.
   */
  private async tripChanges(
    tx: Prisma.TransactionClient,
    dto: UpdatePackageDto,
    { flight, booked }: { flight: FlightOnProgramme | null; booked: number },
  ): Promise<Partial<Trip>> {
    const flightId = dto.flightId === undefined ? (flight?.id ?? null) : dto.flightId;
    if (!flightId) return typedTrip(dto);
    if (flightId === flight?.id) return {};
    const joined = await readFlight(tx, flightId);
    const free = freeOnFlight(joined);
    if (free !== null && booked > free) throw new ConflictException(say(
      `لا توجد مقاعد كافية على هذه الرحلة الجوية: المتبقية ${free}، والمحجوزة في البرنامج ${booked}`,
      `Pas assez de places sur ce vol : ${free} restantes, ${booked} prises dans le programme`,
    ));
    return tripOf(joined);
  }

  private assertDates({ departure, returnDate }: { departure?: Date | null; returnDate?: Date | null }) {
    if (endsBeforeStart(departure, returnDate)) {
      throw new BadRequestException(say('تاريخ العودة لا يمكن أن يسبق تاريخ الانطلاق', 'La date de retour ne peut pas précéder la date de départ'));
    }
  }

  /**
   * What the page asks of a programme on sale, checked on the record as it
   * will be: the page only sends the status, and a colleague may have cleared
   * the price it saw.
   */
  private assertOnSale(pkg: OnSale) {
    if (!mayBeOnSale(pkg)) throw new BadRequestException(say(
      'لفتح التسجيل يجب إدخال تاريخ الذهاب وسعر واحد على الأقل',
      'Pour ouvrir les inscriptions, il faut une date de départ et au moins un prix',
    ));
  }

  /** Removing a hotel would lose who sleeps where in it: its rooms are emptied first, on purpose. */
  private assertNobodyLosesRoom(stored: ReadonlyArray<{ id: string; rooms: unknown[] }>, sent: readonly UmrahStayDto[]) {
    const kept = new Set(sent.map(({ id }) => id));
    const lost = stored.findIndex(({ id, rooms }) => rooms.length > 0 && !kept.has(id));
    if (lost >= 0) throw new ConflictException(say(
      `الفندق ${lost + 1}: معتمرون موزعون على غرفه. أفرغ غرفه أولاً ثم احذفه`,
      `Hôtel ${lost + 1} : des pèlerins ont une chambre dans cet hôtel. Videz d’abord ses chambres, puis supprimez-le`,
    ));
  }

  /** Refuses what umrah-offer.ts found wrong, in its words. */
  private assertFits(problem: string | null) {
    if (problem) throw new BadRequestException(problem);
  }

  /** The season proposed for a departure; a date centuries away is a typing error. */
  private seasonFor(departure?: Date | null): number {
    const season = proposedSeason(departure?.toISOString().slice(0, 10));
    if (!isSeason(season)) throw new BadRequestException(say('تحقق من تاريخ الذهاب', 'Vérifiez la date de départ'));
    return season;
  }

  /** Optional columns, listed explicitly; those of the trip are apart (typedTrip). `undefined` leaves a field unchanged. */
  private toData(dto: UpdatePackageDto) {
    return {
      status: dto.status,
      flightId: dto.flightId,
      guideName: dto.guideName,
      guidePhone: dto.guidePhone,
      guidePhoneSaudi: dto.guidePhoneSaudi,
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

const ROOM_PRICES = ['priceQuint', 'priceQuad', 'priceTriple', 'priceDouble', 'priceSingle'] as const;
type RoomPrice = (typeof ROOM_PRICES)[number];
type OnSale = { departure: Date | null } & Record<RoomPrice, MoneyInput | null>;
/** People can only register for a trip with a date and a price. */
const mayBeOnSale = (pkg: OnSale) => pkg.departure !== null && ROOM_PRICES.some((field) => money(pkg[field] ?? 0).gt(0));

/** The prices sent; those left out are not in it. */
const pricesOf = (dto: UpdatePackageDto) =>
  Object.fromEntries(ROOM_PRICES.filter((field) => dto[field] !== undefined).map((field) => [field, dto[field]])) as Partial<Record<RoomPrice, number>>;

/** The trip typed by staff, for a programme without a flight. */
const typedTrip = (dto: UpdatePackageDto) => ({
  airline: dto.airline,
  departure: dateOnly(dto.departure),
  departureTime: dto.departureTime,
  departurePort: dto.departurePort,
  returnDate: dateOnly(dto.returnDate),
  returnTime: dto.returnTime,
  arrivalPort: dto.arrivalPort,
});
type Trip = ReturnType<typeof typedTrip>;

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
 * Stays keep their id from one edit to the next: rooms are arranged for each
 * of them (umrah-rooms.service.ts). An id the package does not have (removed meanwhile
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
