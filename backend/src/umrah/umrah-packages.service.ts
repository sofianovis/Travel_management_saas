import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ActivityService } from '../activity/activity.service.js';
import type { AuthUser } from '../common/auth/auth-user.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { describeChanges, moneyChange } from '../common/changes.js';
import { money, ZERO } from '../common/money.js';
import { dateOnly, endsBeforeStart } from '../common/dates.js';
import { pageArgs, type Page } from '../common/pagination.js';
import { CreatePackageDto, ListPackagesQueryDto, UpdatePackageDto } from './dto/umrah.dto.js';
import { BOOKING_INCLUDE, PILGRIM_INCLUDE, bookingView, pilgrimView } from './umrah-view.js';
import { later, say, type Text } from '../common/i18n/language.js';

/** Bookings money was recorded on, even if all of it was refunded since. */
const EVER_PAID = { OR: [{ ledgerEntries: { some: {} } }, { paidAmount: { gt: 0 } }] } as const satisfies Prisma.UmrahBookingWhereInput;

const WITH_SEATS = { _count: { select: { pilgrims: true } } } as const satisfies Prisma.UmrahPackageInclude;
const PACKAGE_COUNTS = {
  _count: { select: { pilgrims: true, bookings: { where: EVER_PAID } } },
} as const satisfies Prisma.UmrahPackageInclude;

/**
 * A package as the API returns it, with `booked`, its places taken, and
 * `everPaid`: money was recorded on it, so it is closed, never deleted.
 */
const packageView = <T extends { _count: { pilgrims: number; bookings: number } }>({ _count, ...pkg }: T) => ({
  ...pkg,
  booked: _count.pilgrims,
  everPaid: _count.bookings > 0,
});

/** Prices and costs: a change of one is recorded in the activity log, with the old value. */
const LOGGED_MONEY = {
  priceQuad: later('سعر الرباعية', 'prix en quadruple'),
  priceTriple: later('سعر الثلاثية', 'prix en triple'),
  priceDouble: later('سعر الثنائية', 'prix en double'),
  costFlight: later('تكلفة الطيران', 'coût du vol'),
  costHotel: later('تكلفة الفندق', 'coût de l’hôtel'),
  costVisa: later('تكلفة التأشيرة', 'coût du visa'),
} as const satisfies Partial<Record<keyof Prisma.UmrahPackageUncheckedUpdateInput, Text>>;
const MONEY_FIELDS = Object.keys(LOGGED_MONEY) as Array<keyof typeof LOGGED_MONEY>;

/** Umrah packages: the trips an agency sells. Bookings are in UmrahBookingsService. */
@Injectable()
export class UmrahPackagesService {
  constructor(
    private prisma: PrismaService,
    private activityService: ActivityService,
  ) {}

  /** `branchId`: the creating user's branch, recorded for information (packages are agency-wide). */
  async create(dto: CreatePackageDto, agencyId: string, branchId: string | null) {
    this.assertDates(dateOnly(dto.departure), dateOnly(dto.returnDate));
    const pkg = await this.prisma.umrahPackage.create({
      data: { ...this.toData(dto), name: dto.name, agencyId, branchId },
      include: PACKAGE_COUNTS,
    });
    return packageView(pkg);
  }

  /** One page of packages, latest departure first unless another order is asked for. */
  async findPage(agencyId: string, query: ListPackagesQueryDto): Promise<Page<unknown>> {
    const where: Prisma.UmrahPackageWhereInput = { agencyId, status: query.status };
    if (query.search) {
      const contains = { contains: query.search, mode: 'insensitive' as const };
      where.OR = [
        ...(['name', 'flight', 'guideName', 'makkahHotel', 'madinahHotel'] as const).map((field) => ({ [field]: contains })),
        { bookings: { some: { OR: [{ reference: contains }, { customer: { name: contains } }] } } },
        { pilgrims: { some: { customer: { OR: [{ name: contains }, { nameLatin: contains }, { passport: contains }] } } } },
      ];
    }
    const direction = query.direction ?? 'desc';
    const [items, total] = await this.prisma.$transaction([
      this.prisma.umrahPackage.findMany({
        where,
        include: PACKAGE_COUNTS,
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
    return packages.map(({ _count, ...pkg }) => ({ ...pkg, booked: _count.pilgrims }));
  }

  /** The numbers on top of the page. Free seats count open packages only. */
  async stats(agencyId: string) {
    const [open, pilgrims, balance] = await this.prisma.$transaction([
      this.prisma.umrahPackage.findMany({ where: { agencyId, status: 'open' }, select: { capacity: true, ...WITH_SEATS } }),
      this.prisma.pilgrim.aggregate({ where: { package: { agencyId } }, _count: true, _sum: { price: true } }),
      this.prisma.umrahBooking.aggregate({ where: { agencyId }, _sum: { paidAmount: true, cancellationFees: true } }),
    ]);
    return {
      open: open.length,
      pilgrims: pilgrims._count,
      freeSeats: open.reduce((sum, p) => sum + Math.max(p.capacity - p._count.pilgrims, 0), 0),
      outstanding: money(pilgrims._sum.price ?? ZERO).plus(balance._sum.cancellationFees ?? ZERO).minus(balance._sum.paidAmount ?? ZERO),
    };
  }

  /** The package with its bookings (balances) and its manifest, both in booking order. */
  async findOne(id: string, agencyId: string) {
    const pkg = await this.prisma.umrahPackage.findFirst({
      where: { id, agencyId },
      include: {
        ...PACKAGE_COUNTS,
        bookings: { include: BOOKING_INCLUDE, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
        pilgrims: { include: PILGRIM_INCLUDE, orderBy: [{ booking: { createdAt: 'asc' } }, { customer: { name: 'asc' } }, { id: 'asc' }] },
      },
    });
    if (!pkg) throw new NotFoundException(say('البرنامج غير موجود', 'Programme introuvable'));
    const { bookings, pilgrims, ...rest } = pkg;
    return { ...packageView(rest), bookings: bookings.map(bookingView), pilgrims: pilgrims.map(pilgrimView) };
  }

  /** Edits the package. New prices and costs are recorded in the activity log with the old ones. */
  async update(id: string, dto: UpdatePackageDto, user: AuthUser) {
    const { agencyId } = user;
    const { before, pkg } = await this.prisma.$transaction(async (tx) => {
      // Locked: a booking made meanwhile could otherwise exceed a lowered capacity.
      const existing = await lockPackage(tx, id, agencyId);
      this.assertDates(
        dto.departure !== undefined ? dateOnly(dto.departure) : existing.departure,
        dto.returnDate !== undefined ? dateOnly(dto.returnDate) : existing.returnDate,
      );
      if (dto.capacity !== undefined && dto.capacity < existing._count.pilgrims) {
        throw new BadRequestException(say(
          `السعة لا يمكن أن تكون أقل من عدد المعتمرين المسجلين (${existing._count.pilgrims})`,
          `Le nombre de places ne peut pas être inférieur au nombre de pèlerins inscrits (${existing._count.pilgrims})`,
        ));
      }
      const updated = await tx.umrahPackage.update({ where: { id }, data: { ...this.toData(dto), name: dto.name }, include: PACKAGE_COUNTS });
      return { before: existing, pkg: updated };
    });
    const changes = describeChanges(pkg.name, MONEY_FIELDS.map((field) => moneyChange(LOGGED_MONEY[field], before[field], pkg[field])));
    if (changes) this.activityService.record(user, 'تعديل أسعار برنامج', changes);
    return packageView(pkg);
  }

  /**
   * Only a package with no pilgrims that never had money on it can be deleted;
   * the others are closed and stay in the history (decided 2026-12-20; the
   * database refuses too).
   */
  async remove(id: string, user: AuthUser) {
    const pkg = await this.prisma.$transaction(async (tx) => {
      const { name, _count } = await lockPackage(tx, id, user.agencyId);
      if (_count.pilgrims > 0) {
        throw new ConflictException(say(
          `لا يمكن حذف برنامج فيه معتمرون (${_count.pilgrims}): ألغِ حجوزاتهم أولاً`,
          `Un programme qui a des pèlerins (${_count.pilgrims}) ne peut pas être supprimé : annulez d’abord leurs réservations`,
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

  private assertDates(departure?: Date | null, returnDate?: Date | null) {
    if (endsBeforeStart(departure, returnDate)) {
      throw new BadRequestException(say('تاريخ العودة لا يمكن أن يسبق تاريخ الانطلاق', 'La date de retour ne peut pas précéder la date de départ'));
    }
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
      makkahHotel: dto.makkahHotel,
      madinahHotel: dto.madinahHotel,
      guideName: dto.guideName,
      capacity: dto.capacity,
      priceQuad: dto.priceQuad,
      priceTriple: dto.priceTriple,
      priceDouble: dto.priceDouble,
      costFlight: dto.costFlight,
      costHotel: dto.costHotel,
      costVisa: dto.costVisa,
    } satisfies Prisma.UmrahPackageUncheckedUpdateInput;
  }
}

/**
 * Locks the package row for the rest of the transaction, so two bookings
 * cannot both take the last seats or beds, and returns it with its pilgrim
 * count. 404 for a missing package and for another agency's alike.
 */
export async function lockPackage(tx: Prisma.TransactionClient, id: string, agencyId: string) {
  const locked = await tx.$queryRaw<unknown[]>`
    SELECT "id" FROM "UmrahPackage" WHERE "id" = ${id} AND "agencyId" = ${agencyId} FOR UPDATE`;
  if (locked.length === 0) throw new NotFoundException(say('البرنامج غير موجود', 'Programme introuvable'));
  return tx.umrahPackage.findUniqueOrThrow({ where: { id }, include: WITH_SEATS });
}
