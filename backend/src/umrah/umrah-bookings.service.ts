import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ActivityService, type LogDetails } from '../activity/activity.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { LedgerActor, LedgerService } from '../finance/ledger.service.js';
import { MoneyInput, ZERO, money } from '../common/money.js';
import { nextReference } from '../common/references.js';
import { CreateUmrahBookingDto, UmrahPaymentDto, UpdatePilgrimDto, WithdrawPilgrimsDto } from './dto/umrah.dto.js';
import { bookingTotals, feesAfterRefund, packagePrice, refundableAfterWithdrawal, ROOM_CAPACITY, RoomType, settleWithdrawal } from './umrah-rules.js';
import { lockPackage } from './umrah-packages.service.js';
import { BOOKING_INCLUDE, PILGRIM_INCLUDE, bookingView, pilgrimView } from './umrah-view.js';
import { say } from '../common/i18n/language.js';
import { assertRight, type Right } from '../common/auth/rights.js';

/** Customer tag that blocks a booking (set on the customers page). */
const BLACKLIST_TAG = 'محظور (Blacklist)';
const DEFAULT_METHOD = 'Cash';
const INCOME_CATEGORY = 'umrah_sales';

const LOCKED_BOOKING = {
  customer: { select: { name: true } },
  package: { select: { name: true } },
  pilgrims: { select: { id: true, price: true, customer: { select: { name: true } } } },
} as const satisfies Prisma.UmrahBookingInclude;
type LockedBooking = Prisma.UmrahBookingGetPayload<{ include: typeof LOCKED_BOOKING }>;

/**
 * Umrah bookings (decided 2026-12-15): places on a package for one or more
 * people, with one payer and one balance. Every change of what was paid goes
 * through the ledger, in the same transaction and under a lock on the booking.
 * Locks are always taken in the order package, booking.
 */
@Injectable()
export class UmrahBookingsService {
  private readonly logger = new Logger(UmrahBookingsService.name);

  constructor(
    private prisma: PrismaService,
    private activityService: ActivityService,
    private ledger: LedgerService,
  ) {}

  /** Every booking with its balance and the travellers' names, newest first. */
  async findSummary(agencyId: string) {
    const bookings = await this.prisma.umrahBooking.findMany({
      where: { agencyId },
      select: {
        id: true,
        reference: true,
        customerId: true,
        customer: { select: { name: true, phone: true } },
        package: { select: { id: true, name: true, departure: true } },
        paidAmount: true,
        cancellationFees: true,
        createdAt: true,
        pilgrims: { select: { price: true, customer: { select: { name: true, passport: true } } } },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
    });
    return bookings.map(({ customer, pilgrims, ...booking }) => ({
      ...booking,
      customerName: customer.name,
      phone: customer.phone,
      ...bookingTotals({ ...booking, pilgrims }),
      pilgrims: pilgrims.map((p) => p.customer),
    }));
  }

  /**
   * Books the travellers onto an open package. The price of each is the
   * package's for their room type unless staff agreed another one, and it is
   * fixed from then on.
   */
  async create(packageId: string, dto: CreateUmrahBookingDto, actor: LedgerActor) {
    const people = await this.loadPeople(actor.agencyId, [dto.customerId, ...dto.pilgrims.map((p) => p.customerId)]);

    const { booking, packageName, discounts } = await this.prisma.$transaction(async (tx) => {
      const pkg = await lockPackage(tx, packageId, actor.agencyId);
      if (pkg.status !== 'open') throw new ConflictException(say(
        'هذا البرنامج غير مفتوح للتسجيل',
        'Les inscriptions à ce programme ne sont pas ouvertes',
      ));
      const freeSeats = Math.max(pkg.capacity - pkg._count.pilgrims, 0);
      if (dto.pilgrims.length > freeSeats) {
        throw new ConflictException(say(
          `لا توجد مقاعد كافية في الرحلة (المقاعد المتبقية: ${freeSeats})`,
          `Il n’y a pas assez de places (places restantes : ${freeSeats})`,
        ));
      }
      const already = await tx.pilgrim.findFirst({
        where: { packageId, customerId: { in: dto.pilgrims.map((p) => p.customerId) } },
        select: { customer: { select: { name: true } } },
      });
      if (already) throw new ConflictException(say(
        `${already.customer.name} مسجل في هذه الرحلة من قبل`,
        `${already.customer.name} est déjà inscrit à ce voyage`,
      ));

      const pilgrims = dto.pilgrims.map((p) => {
        const listed = packagePrice(pkg, p.roomType);
        const price = p.price === undefined ? listed : money(p.price);
        if (!price) throw new BadRequestException(say(
          'لا يوجد سعر لهذا النوع من الغرف في البرنامج',
          'Le programme n’a pas de prix pour ce type de chambre',
        ));
        return { packageId, customerId: p.customerId, roomType: p.roomType, price, listed };
      });
      // Below the programme's price for the room: a discount (phase 1, piece 3).
      if (pilgrims.some((p) => p.listed && p.price.lt(p.listed))) assertRight(actor, 'price.discount');
      const paidAmount = dto.paidAmount ?? 0;
      this.assertPaidWithinTotal(bookingTotals({ pilgrims, cancellationFees: ZERO, paidAmount }).remaining);

      const created = await tx.umrahBooking.create({
        data: {
          reference: await nextReference(tx, 'U', actor.agencyId),
          agencyId: actor.agencyId,
          branchId: actor.branchId,
          packageId,
          customerId: dto.customerId,
          paidAmount,
          paymentMethod: paidAmount > 0 ? (dto.paymentMethod ?? DEFAULT_METHOD) : null,
          notes: dto.notes,
          createdById: actor.userId,
          pilgrims: { create: pilgrims.map(({ listed: _listed, ...p }) => p) },
        },
        include: { customer: { select: { name: true } }, package: { select: { name: true } } },
      });
      await this.recordPaymentChange(tx, actor, created, ZERO, created.paymentMethod);
      return {
        booking: await this.readBack(tx, created.id),
        packageName: pkg.name,
        discounts: pilgrims.filter((p) => !p.listed || !p.price.eq(p.listed)),
      };
    });

    this.log(
      actor, 'حجز عمرة',
      () => {
        const booked = say(
          `تم تسجيل الحجز ${booking.reference} (${booking.places} معتمر) في برنامج ${packageName}`,
          `Réservation ${booking.reference} (pèlerins : ${booking.places}) au programme ${packageName}`,
        );
        const agreed = discounts.map((p) => {
          const name = people.get(p.customerId);
          return say(`${name}: ${p.price} د.ج بدل ${p.listed ?? '—'}`, `${name} : ${p.price} DA au lieu de ${p.listed ?? '—'}`);
        });
        return agreed.length ? `${booked}${say('. سعر خاص: ', '. Prix spécial : ')}${agreed.join(say('، ', ', '))}` : booked;
      },
    );
    return booking;
  }

  /** Adds an instalment to, or gives a refund from, what the payer has paid. */
  async recordPayment(id: string, dto: UmrahPaymentDto, actor: LedgerActor) {
    const refund = dto.direction === 'refund';
    const booking = await this.prisma.$transaction(async (tx) => {
      const existing = await this.lockBooking(tx, id, actor.agencyId);
      const paidAmount = refund ? existing.paidAmount.minus(dto.amount) : existing.paidAmount.plus(dto.amount);
      if (paidAmount.lt(0)) throw new BadRequestException(say(
        'مبلغ الاسترجاع يتجاوز ما دفعه العميل',
        'Le remboursement dépasse ce que le client a payé',
      ));
      if (refund) await this.ledger.assertRefundable(tx, { umrahBookingId: id }, existing.paidAmount, dto.amount);
      else this.assertPaidWithinTotal(bookingTotals({ ...existing, paidAmount }).remaining);
      const cancellationFees = refund ? feesAfterRefund(existing.cancellationFees, dto.amount) : existing.cancellationFees;
      return this.settle(tx, actor, existing, { paidAmount, cancellationFees }, dto.method, dto.note);
    });
    this.log(
      actor, refund ? 'استرجاع دفعة' : 'دفعة حجز',
      () => {
        const about = `${booking.reference} (${booking.customer.name})`;
        return refund
          ? say(`استرجاع ${dto.amount} د.ج على حجز العمرة ${about}`, `Remboursement de ${dto.amount} DA sur la réservation Omra ${about}`)
          : say(`دفعة ${dto.amount} د.ج على حجز العمرة ${about}`, `Paiement de ${dto.amount} DA sur la réservation Omra ${about}`);
      },
    );
    return booking;
  }

  /**
   * Frees the places of pilgrims who withdraw. The booking itself stays, even
   * when nobody is left on it: it carries the history and any fee kept.
   */
  async withdraw(id: string, dto: WithdrawPilgrimsDto, actor: LedgerActor) {
    const { booking, names } = await this.prisma.$transaction(async (tx) => {
      const existing = await this.lockBooking(tx, id, actor.agencyId);
      const leaving = existing.pilgrims.filter((p) => dto.pilgrimIds.includes(p.id));
      if (leaving.length !== dto.pilgrimIds.length) throw new NotFoundException(say(
        'المعتمر غير موجود في هذا الحجز',
        'Ce pèlerin n’est pas dans cette réservation',
      ));

      const staying = { ...existing, pilgrims: existing.pilgrims.filter((p) => !dto.pilgrimIds.includes(p.id)) };
      const refundable = refundableAfterWithdrawal(staying);
      if (refundable.lt(dto.refundAmount)) {
        throw new BadRequestException(say(
          `أقصى مبلغ يمكن استرجاعه هو ${refundable} د.ج (المدفوع زيادة على سعر الباقين)`,
          `Le remboursement possible est de ${refundable} DA au maximum (ce qui dépasse le prix de ceux qui restent)`,
        ));
      }
      await this.ledger.assertRefundable(tx, { umrahBookingId: id }, existing.paidAmount, dto.refundAmount);
      await tx.pilgrim.deleteMany({ where: { id: { in: dto.pilgrimIds }, bookingId: id } });
      const method = dto.method ?? existing.paymentMethod;
      return {
        booking: await this.settle(tx, actor, existing, settleWithdrawal(staying, dto.refundAmount), method),
        names: leaving.map((p) => p.customer.name),
      };
    });
    this.log(actor, 'انسحاب معتمر', () =>
      say(
        `انسحاب ${names.join('، ')} من حجز العمرة ${booking.reference}، المسترجع: ${dto.refundAmount} د.ج`,
        `Désistement sur la réservation Omra ${booking.reference} : ${names.join(', ')}, remboursé : ${dto.refundAmount} DA`,
      ),
    );
    return booking;
  }

  /** Edits a manifest line: visa, room, bus, or the price agreed. */
  async updatePilgrim(
    id: string,
    dto: UpdatePilgrimDto,
    user: { userId: string; agencyId: string; branchId: string | null; rights: readonly Right[] },
  ) {
    const found = await this.findPilgrim(this.prisma, id, user.agencyId);
    const { before, pilgrim } = await this.prisma.$transaction(async (tx) => {
      // Two people given the last bed at once must wait for each other.
      const pkg = await lockPackage(tx, found.packageId, user.agencyId);
      const booking = dto.price === undefined ? null : await this.lockBooking(tx, found.bookingId, user.agencyId);
      const existing = await this.findPilgrim(tx, id, user.agencyId);

      const roomType = dto.roomType ?? existing.roomType;
      // A room number belongs to one type of room: changing the type frees the bed.
      const roomNumber = dto.roomNumber !== undefined ? dto.roomNumber : roomType === existing.roomType ? undefined : null;
      if (roomNumber) await this.assertBedFree(tx, existing.packageId, id, roomType as RoomType, roomNumber);
      if (booking) {
        // A discount (phase 1, piece 3): lowered below the programme's price for the room, or once money was paid.
        const price = money(dto.price!);
        const listed = packagePrice(pkg, roomType);
        if (price.lt(existing.price) && ((listed && price.lt(listed)) || booking.paidAmount.gt(0))) assertRight(user, 'price.discount');
        const pilgrims = booking.pilgrims.map((p) => (p.id === id ? { price: dto.price! } : p));
        this.assertPaidWithinTotal(bookingTotals({ ...booking, pilgrims }).remaining);
      }
      return {
        before: existing,
        pilgrim: await tx.pilgrim.update({
          where: { id },
          data: {
            visaStatus: dto.visaStatus,
            visaNumber: dto.visaNumber,
            roomType: dto.roomType,
            roomNumber,
            busNumber: dto.busNumber,
            price: dto.price,
          },
          include: PILGRIM_INCLUDE,
        }),
      };
    });
    if (!pilgrim.price.eq(before.price)) {
      this.log(user, 'تعديل سعر معتمر', () =>
        say(
          `${pilgrim.customer.name}: من ${before.price} إلى ${pilgrim.price} د.ج`,
          `${pilgrim.customer.name} : de ${before.price} à ${pilgrim.price} DA`,
        ),
      );
    }
    return pilgrimView(pilgrim);
  }

  // ---------------------------------------------------------------------------

  /** Names of the people involved, after checking they are this agency's and not blacklisted. */
  private async loadPeople(agencyId: string, ids: string[]): Promise<Map<string, string>> {
    const unique = [...new Set(ids)];
    const customers = await this.prisma.customer.findMany({
      where: { id: { in: unique }, agencyId },
      select: { id: true, name: true, tags: true },
    });
    // Same message for "missing" and "other agency": ids of other tenants cannot be probed.
    if (customers.length !== unique.length) throw new BadRequestException(say('العميل غير موجود', 'Client introuvable'));
    const blocked = customers.find((c) => c.tags.includes(BLACKLIST_TAG));
    if (blocked) throw new ConflictException(say(
      `لا يمكن الحجز: العميل (${blocked.name}) مدرج في القائمة السوداء`,
      `Réservation impossible : le client (${blocked.name}) est sur la liste noire`,
    ));
    return new Map(customers.map((c) => [c.id, c.name]));
  }

  /** A room holds as many people as its type, all of that type. */
  private async assertBedFree(tx: Prisma.TransactionClient, packageId: string, pilgrimId: string, roomType: RoomType, roomNumber: string) {
    const inRoom = await tx.pilgrim.findMany({ where: { packageId, roomNumber, id: { not: pilgrimId } }, select: { roomType: true } });
    if (inRoom.some((p) => p.roomType !== roomType)) throw new ConflictException(say(
      `الغرفة ${roomNumber} مخصصة لنوع آخر من الغرف`,
      `La chambre ${roomNumber} est d’un autre type`,
    ));
    if (inRoom.length >= ROOM_CAPACITY[roomType]) throw new ConflictException(say(
      `الغرفة ${roomNumber} ممتلئة (${inRoom.length} أسرّة)`,
      `La chambre ${roomNumber} est complète (lits : ${inRoom.length})`,
    ));
  }

  /** A pilgrim of one of this agency's packages. */
  private async findPilgrim(db: Pick<Prisma.TransactionClient, 'pilgrim'>, id: string, agencyId: string) {
    const pilgrim = await db.pilgrim.findFirst({ where: { id, package: { agencyId } } });
    if (!pilgrim) throw new NotFoundException(say('المعتمر غير موجود', 'Pèlerin introuvable'));
    return pilgrim;
  }

  /** Holds the booking row until the transaction ends, so money changes are applied one after the other. */
  private async lockBooking(tx: Prisma.TransactionClient, id: string, agencyId: string): Promise<LockedBooking> {
    const locked = await tx.$queryRaw<unknown[]>`
      SELECT "id" FROM "UmrahBooking" WHERE "id" = ${id} AND "agencyId" = ${agencyId} FOR UPDATE`;
    if (locked.length === 0) throw new NotFoundException(say('الحجز غير موجود', 'Réservation introuvable'));
    return tx.umrahBooking.findUniqueOrThrow({ where: { id }, include: LOCKED_BOOKING });
  }

  /** Saves a new balance with its ledger entry. */
  private async settle(
    tx: Prisma.TransactionClient,
    actor: LedgerActor,
    existing: LockedBooking,
    balance: { paidAmount: MoneyInput; cancellationFees: MoneyInput },
    method: string | null,
    note?: string | null,
  ) {
    const updated = await tx.umrahBooking.update({
      where: { id: existing.id },
      // The last method used: the default for the next payment or refund.
      data: { ...balance, paymentMethod: method },
      include: { customer: { select: { name: true } } },
    });
    await this.recordPaymentChange(tx, actor, { ...updated, package: existing.package }, existing.paidAmount, method, note);
    return this.readBack(tx, existing.id);
  }

  /** The booking as the API returns it, after its ledger entry was written. */
  private async readBack(tx: Prisma.TransactionClient, id: string) {
    return bookingView(await tx.umrahBooking.findUniqueOrThrow({ where: { id }, include: BOOKING_INCLUDE }));
  }

  private recordPaymentChange(
    tx: Prisma.TransactionClient,
    actor: LedgerActor,
    booking: { id: string; reference: string; customerId: string; paidAmount: MoneyInput; customer: { name: string }; package: { name: string } },
    previous: MoneyInput,
    method: string | null,
    note?: string | null,
  ) {
    const about = () => `${booking.customer.name} - ${say('رحلة:', 'voyage :')} ${booking.package.name}`;
    return this.ledger.recordPaymentChange(tx, actor, {
      source: 'umrah',
      previous,
      current: booking.paidAmount,
      incomeCategory: INCOME_CATEGORY,
      method: method ?? DEFAULT_METHOD,
      notes: {
        payment: () => `${say('دفعة حجز عمرة:', 'Paiement de réservation Omra :')} ${about()}`,
        refund: () => `${say('استرجاع من حجز عمرة:', 'Remboursement de réservation Omra :')} ${about()} (${booking.reference})`,
      },
      note,
      ref: booking.reference,
      umrahBookingId: booking.id,
      customerId: booking.customerId,
    });
  }

  /** `remaining` below zero means more was paid than the booking costs. */
  private assertPaidWithinTotal(remaining: MoneyInput) {
    if (money(remaining).lt(0)) throw new BadRequestException(say(
      'المبلغ المدفوع يتجاوز ثمن الحجز',
      'Le montant payé dépasse le prix de la réservation',
    ));
  }

  private log(actor: { userId: string; agencyId: string; branchId: string | null }, action: string, details: LogDetails) {
    this.activityService
      .logAction(actor.userId, actor.agencyId, actor.branchId, action, details)
      .catch((error: unknown) => this.logger.warn(`Activity log failed: ${String(error)}`));
  }
}
