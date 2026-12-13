import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma, UmrahPackage } from '@prisma/client';
import { ActivityService } from '../activity/activity.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { EXPENSE, INCOME, LedgerService, REFUND_CATEGORY } from '../finance/ledger.service.js';
import { Money, ZERO } from '../common/money.js';
import { dateOnly, endsBeforeStart } from '../common/dates.js';
import {
  BookPackageDto,
  CancelBookingDto,
  CreatePackageDto,
  CreatePilgrimDto,
  UpdatePackageDto,
  UpdatePilgrimDto,
} from './dto/umrah.dto.js';

/** Who is acting. Money they receive or pay out goes to their branch and open till shift. */
export interface Actor {
  userId: string;
  agencyId: string;
  branchId: string | null;
}

/** Customer tag that blocks a booking (set on the customers page). */
const BLACKLIST_TAG = 'محظور (Blacklist)';


type PackageWithPilgrims = Prisma.UmrahPackageGetPayload<{ include: { pilgrims: true } }>;

/** The page reads prices and costs as nested objects. */
function toView(pkg: PackageWithPilgrims) {
  return {
    ...pkg,
    prices: { quad: pkg.priceQuad, triple: pkg.priceTriple, double: pkg.priceDouble },
    costs: { flight: pkg.costFlight, hotel: pkg.costHotel, visa: pkg.costVisa },
  };
}

/** Price per person for a room type; a package without that price charges 0. */
function priceFor(pkg: UmrahPackage, roomType: string): Money {
  const byRoom: Record<string, Money | null> = { quad: pkg.priceQuad, triple: pkg.priceTriple, double: pkg.priceDouble };
  return byRoom[roomType] ?? ZERO;
}

@Injectable()
export class UmrahService {
  private readonly logger = new Logger(UmrahService.name);

  constructor(
    private prisma: PrismaService,
    private activityService: ActivityService,
    private ledger: LedgerService,
  ) {}

  // ---------------------------------------------------------------------------
  // Packages

  /** `branchId`: the creating user's branch, recorded for information (packages are agency-wide). */
  async create(dto: CreatePackageDto, agencyId: string, branchId: string | null) {
    this.assertDates(dateOnly(dto.departure), dateOnly(dto.returnDate));
    const pkg = await this.prisma.umrahPackage.create({
      data: { ...this.toData(dto), name: dto.name, agencyId, branchId },
      include: { pilgrims: true },
    });
    return toView(pkg);
  }

  async findAll(agencyId: string) {
    // Packages belong to the agency as a whole (no branch column).
    const pkgs = await this.prisma.umrahPackage.findMany({
      where: { agencyId },
      include: { pilgrims: true },
      orderBy: { departure: 'desc' },
    });
    return pkgs.map(toView);
  }

  async findOne(id: string, agencyId: string) {
    // Previously returned nothing at all (missing `return`).
    const pkg = await this.prisma.umrahPackage.findFirst({ where: { id, agencyId }, include: { pilgrims: true } });
    if (!pkg) throw new NotFoundException('البرنامج غير موجود');
    return toView(pkg);
  }

  async update(id: string, dto: UpdatePackageDto, agencyId: string) {
    const existing = await this.prisma.umrahPackage.findFirst({
      where: { id, agencyId },
      include: { _count: { select: { pilgrims: true } } },
    });
    if (!existing) throw new NotFoundException('البرنامج غير موجود');

    this.assertDates(
      dto.departure !== undefined ? dateOnly(dto.departure) : existing.departure,
      dto.returnDate !== undefined ? dateOnly(dto.returnDate) : existing.returnDate,
    );
    if (dto.capacity !== undefined && dto.capacity < existing._count.pilgrims) {
      throw new BadRequestException(`السعة لا يمكن أن تكون أقل من عدد المعتمرين المسجلين (${existing._count.pilgrims})`);
    }

    const pkg = await this.prisma.umrahPackage.update({
      where: { id },
      data: { ...this.toData(dto), name: dto.name },
      include: { pilgrims: true },
    });
    return toView(pkg);
  }

  /**
   * Only an empty package can be deleted (decision 2026-12-13): deleting one
   * with pilgrims used to drop them silently while keeping their payments as
   * income. Their bookings are cancelled first, each recording its refund.
   */
  async remove(id: string, agencyId: string) {
    const pkg = await this.prisma.umrahPackage.findFirst({
      where: { id, agencyId },
      include: { _count: { select: { pilgrims: true } } },
    });
    if (!pkg) throw new NotFoundException('البرنامج غير موجود');
    if (pkg._count.pilgrims > 0) {
      throw new ConflictException(`لا يمكن حذف برنامج فيه معتمرون (${pkg._count.pilgrims}): ألغِ حجوزاتهم أولاً`);
    }
    await this.prisma.umrahPackage.delete({ where: { id } });
    return { success: true };
  }

  // ---------------------------------------------------------------------------
  // Bookings

  /**
   * Books a customer and selected family members onto a package.
   * Names, birth dates and passports come from the customer files, and the
   * price from the package: the page's own figures are not trusted.
   */
  async bookPackage(packageId: string, dto: BookPackageDto, actor: Actor) {
    const memberIds = [...new Set(dto.membersToBook.map((m) => m.id))];
    const customers = await this.prisma.customer.findMany({
      where: { id: { in: [...new Set([dto.customerId, ...memberIds])] }, agencyId: actor.agencyId },
      select: { id: true, name: true, dateOfBirth: true, passport: true, nationality: true, tags: true },
    });
    const byId = new Map(customers.map((c) => [c.id, c]));
    // Same message for "missing" and "other agency": ids of other tenants cannot be probed.
    if (!byId.has(dto.customerId) || memberIds.some((id) => !byId.has(id))) {
      throw new BadRequestException('العميل غير موجود');
    }
    const blocked = customers.find((c) => c.tags.includes(BLACKLIST_TAG));
    if (blocked) throw new ConflictException(`لا يمكن الحجز: العميل (${blocked.name}) مدرج في القائمة السوداء`);

    const result = await this.prisma.$transaction(async (tx) => {
      const pkg = await this.lockPackage(tx, packageId, actor.agencyId);
      const freeSeats = pkg.capacity - pkg._count.pilgrims;
      if (memberIds.length > freeSeats) {
        throw new ConflictException(`لا توجد مقاعد كافية في الرحلة (المقاعد المتبقية: ${Math.max(freeSeats, 0)})`);
      }

      // Unpaid pilgrims owe the price: recording it as paid made a later
      // cancellation "refund" money that was never received.
      const pricePaid = dto.isPaid ? priceFor(pkg, dto.roomType) : ZERO;
      const pilgrims = [];
      for (const id of memberIds) {
        const customer = byId.get(id)!;
        pilgrims.push(
          await tx.pilgrim.create({
            data: {
              packageId,
              linkedCustomerId: dto.customerId,
              name: customer.name,
              dateOfBirth: customer.dateOfBirth, // was read from a field the page never sends
              passport: customer.passport,
              nationality: customer.nationality ?? undefined,
              roomType: dto.roomType,
              visaNumber: dto.visaNumber,
              pricePaid,
            },
          }),
        );
      }

      const amount = pricePaid.mul(pilgrims.length);
      if (amount.gt(0)) {
        await this.recordCashEntry(tx, actor, {
          type: INCOME,
          category: 'مبيعات عمرة',
          status: 'مؤكد',
          amount,
          ref: pilgrims.map((p) => p.id).join(','),
          notes: `حجز مجموعة عمرة (${pilgrims.length} معتمرين) - رحلة: ${pkg.name}`,
          customerId: dto.customerId,
        });
      }
      return { pkg, pilgrims, amount };
    });

    this.log(actor, 'إضافة معتمر', `تم تسجيل ${result.pilgrims.length} معتمرين في برنامج ${result.pkg.name}`);
    return { success: true, pilgrims: result.pilgrims, amountCharged: result.amount };
  }

  /** Withdraws one pilgrim and refunds what that pilgrim actually paid. */
  async cancelBooking(packageId: string, dto: CancelBookingDto, actor: Actor) {
    const refunded = await this.withdrawPilgrim(packageId, dto.pilgrimId, actor);
    return { success: true, refundedAmount: refunded.amount };
  }

  /**
   * Withdraws a pilgrim and refunds what they paid, in one transaction. Used
   * by booking cancellation and by deleting from the manifest, which used to
   * delete without the refund.
   */
  private async withdrawPilgrim(packageId: string, pilgrimId: string, actor: Actor) {
    const refunded = await this.prisma.$transaction(async (tx) => {
      const pilgrim = await this.findPilgrimOrThrow(tx, pilgrimId, actor.agencyId, packageId);
      await tx.pilgrim.delete({ where: { id: pilgrim.id } });
      await this.recordCashEntry(tx, actor, {
        type: EXPENSE,
        category: REFUND_CATEGORY,
        status: 'منجز',
        amount: pilgrim.pricePaid,
        ref: pilgrim.id,
        notes: `استرجاع أموال إلغاء حجز المعتمر ${pilgrim.name} - برنامج: ${pilgrim.package.name}`,
        customerId: pilgrim.linkedCustomerId,
      });
      return { ...pilgrim, packageName: pilgrim.package.name, amount: pilgrim.pricePaid };
    });
    this.log(actor, 'إلغاء حجز', `إلغاء حجز المعتمر ${refunded.name} من برنامج ${refunded.packageName}`);
    return refunded;
  }

  // ---------------------------------------------------------------------------
  // Pilgrims (manifest)

  async addPilgrim(packageId: string, dto: CreatePilgrimDto, actor: Actor) {
    if (dto.linkedCustomerId) {
      const customer = await this.prisma.customer.findFirst({
        where: { id: dto.linkedCustomerId, agencyId: actor.agencyId },
        select: { id: true },
      });
      if (!customer) throw new BadRequestException('العميل غير موجود');
    }

    return this.prisma.$transaction(async (tx) => {
      const pkg = await this.lockPackage(tx, packageId, actor.agencyId);
      if (pkg._count.pilgrims >= pkg.capacity) throw new ConflictException('هذا البرنامج ممتلئ بالكامل');

      const pilgrim = await tx.pilgrim.create({
        data: {
          ...this.toPilgrimData(dto),
          name: dto.name,
          packageId,
          linkedCustomerId: dto.linkedCustomerId,
          pricePaid: dto.pricePaid ?? 0,
        },
      });
      if (pilgrim.pricePaid.gt(0)) {
        await this.recordCashEntry(tx, actor, {
          type: INCOME,
          category: 'مبيعات عمرة',
          status: 'مؤكد',
          amount: pilgrim.pricePaid,
          ref: pilgrim.id,
          notes: `دفعة معتمر: ${pilgrim.name} (رحلة: ${pkg.name})`,
          customerId: pilgrim.linkedCustomerId,
        });
      }
      return pilgrim;
    });
  }

  /** `packageId` is optional: the page edits pilgrims by id alone. */
  async updatePilgrim(pilgrimId: string, dto: UpdatePilgrimDto, agencyId: string, packageId?: string) {
    await this.findPilgrimOrThrow(this.prisma, pilgrimId, agencyId, packageId);
    return this.prisma.pilgrim.update({ where: { id: pilgrimId }, data: { ...this.toPilgrimData(dto), name: dto.name } });
  }

  /** Same as cancelling the pilgrim's booking: what they paid is refunded. */
  async removePilgrim(packageId: string, pilgrimId: string, actor: Actor) {
    const { package: _pkg, packageName: _name, amount: _amount, ...pilgrim } = await this.withdrawPilgrim(packageId, pilgrimId, actor);
    return pilgrim;
  }

  // ---------------------------------------------------------------------------

  /**
   * Locks the package row for the rest of the transaction, so two bookings
   * cannot both take the last seats, and returns it with its pilgrim count.
   */
  private async lockPackage(tx: Prisma.TransactionClient, packageId: string, agencyId: string) {
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM "UmrahPackage" WHERE id = ${packageId} AND "agencyId" = ${agencyId} FOR UPDATE`;
    if (locked.length === 0) throw new NotFoundException('البرنامج غير موجود');
    return tx.umrahPackage.findUniqueOrThrow({
      where: { id: packageId },
      include: { _count: { select: { pilgrims: true } } },
    });
  }

  /**
   * A pilgrim of one of this agency's packages. Pilgrims were previously
   * changed or deleted by id alone, so any agency could alter another's.
   */
  private async findPilgrimOrThrow(
    db: Prisma.TransactionClient,
    pilgrimId: string,
    agencyId: string,
    packageId?: string,
  ) {
    const pilgrim = await db.pilgrim.findFirst({
      where: { id: pilgrimId, ...(packageId ? { packageId } : {}), package: { agencyId } },
      include: { package: { select: { name: true } } },
    });
    if (!pilgrim) throw new NotFoundException('المعتمر غير موجود');
    return pilgrim;
  }

  /**
   * An Umrah cash entry through the ledger (actor's branch and open till
   * shift; a zero amount writes nothing). Umrah payments are taken in cash.
   */
  private recordCashEntry(
    tx: Prisma.TransactionClient,
    actor: Actor,
    entry: { type: typeof INCOME | typeof EXPENSE; category: string; status: string; amount: Money; ref: string; notes: string; customerId: string | null },
  ) {
    return this.ledger.record(tx, actor, { ...entry, source: 'umrah', method: 'Cash' });
  }

  private assertDates(departure?: Date | null, returnDate?: Date | null) {
    if (endsBeforeStart(departure, returnDate)) {
      throw new BadRequestException('تاريخ العودة لا يمكن أن يسبق تاريخ الانطلاق');
    }
  }

  private log(actor: Actor, action: string, details: string) {
    this.activityService
      .logAction(actor.userId, actor.agencyId, actor.branchId, action, details)
      .catch((error: unknown) => this.logger.warn(`Activity log failed: ${String(error)}`));
  }

  /** Optional package columns, listed explicitly. `undefined` leaves a field unchanged. */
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
      priceQuad: dto.prices?.quad,
      priceTriple: dto.prices?.triple,
      priceDouble: dto.prices?.double,
      costFlight: dto.costs?.flight,
      costHotel: dto.costs?.hotel,
      costVisa: dto.costs?.visa,
    } satisfies Prisma.UmrahPackageUncheckedUpdateInput;
  }

  private toPilgrimData(dto: UpdatePilgrimDto) {
    return {
      dateOfBirth: dateOnly(dto.dateOfBirth),
      nationality: dto.nationality,
      passport: dto.passport,
      visaStatus: dto.visaStatus,
      visaNumber: dto.visaNumber,
      roomType: dto.roomType,
      roomNumber: dto.roomNumber,
      busNumber: dto.busNumber,
    } satisfies Prisma.PilgrimUncheckedUpdateInput;
  }
}
