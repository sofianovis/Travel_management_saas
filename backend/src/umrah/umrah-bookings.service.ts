import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ActivityService, type LogDetails } from '../activity/activity.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { LedgerActor, LedgerService } from '../finance/ledger.service.js';
import { assertPaidAsShown } from '../finance/paid-moved.js';
import { receiptOf } from '../finance/receipt.js';
import { Money, MoneyInput, ZERO, money } from '../common/money.js';
import { nextReference } from '../common/references.js';
import { CreateUmrahBookingDto, InstalmentsDto, UmrahPaymentDto, UpdatePilgrimDto, WithdrawPilgrimsDto } from './dto/umrah.dto.js';
import {
  ageOn,
  bookingTotals,
  INFANT_AGE_LIMIT,
  keptAfterRefund,
  kindForAge,
  less,
  packagePrice,
  refundableAfterWithdrawal,
  settleWithdrawal,
  takesBed,
  takesSeat,
  type KeptMoney,
  type Traveller,
} from './umrah-rules.js';
import { agencyRules } from './umrah-agency.js';
import { tick } from './umrah-documents.js';
import { freeOnFlight } from './umrah-flights.js';
import { planToStore, propose, type Instalment } from './umrah-instalments.js';
import { freeBeds } from './umrah-rooms.js';
import { lockPackage } from './umrah-seats.js';
import {
  balanceDue,
  bookingTerms,
  daysLeft,
  depositFor,
  isClaimable,
  settleFee,
  termsColumn,
  withdrawalTerms,
  type CancellationRules,
} from './umrah-terms.js';
import { BOOKING_INCLUDE, PILGRIM_INCLUDE, bookingPlan, bookingView, pilgrimView } from './umrah-view.js';
import { businessDate, dayFirst, dayOf, today } from '../common/dates.js';
import { assertUnchanged, noteEdit } from '../common/saving/record-edits.js';
import { PAYMENT_DATES_ACTION, openPayments } from '../common/payment-due.js';
import { say } from '../common/i18n/language.js';
import { assertRight, can, type Right } from '../common/auth/rights.js';
import { isBanned } from '../customers/banned.js';

const DEFAULT_METHOD = 'Cash';
const ADULT = 'adult';
const INCOME_CATEGORY = 'umrah_sales';
/** Activity log: the papers staff say they hold. */
const PAPERS_ACTION = 'وثائق معتمر';

/** Said with a payment: see UmrahPaymentDto. */
type PaymentAbout = Partial<Pick<UmrahPaymentDto, 'note' | 'alreadyCounted'>>;

const LOCKED_BOOKING = {
  customer: { select: { name: true } },
  package: { select: { name: true, departure: true, terms: true } },
  _count: { select: { ledgerEntries: true } },
  pilgrims: { select: { id: true, price: true, contractSignedAt: true, customer: { select: { name: true } } } },
  instalments: BOOKING_INCLUDE.instalments,
} as const satisfies Prisma.UmrahBookingInclude;
type LockedBooking = Prisma.UmrahBookingGetPayload<{ include: typeof LOCKED_BOOKING }>;
type LockedPackage = Awaited<ReturnType<typeof lockPackage>>;
const toInstalment = ({ dueOn, amount }: InstalmentsDto['instalments'][number]): Instalment => ({ dueOn, amount: money(amount) });

/** What a customer file says about a traveller. */
type Person = { name: string; dateOfBirth: Date | null };

/**
 * Umrah bookings (decided 2026-12-15): places on a package for one or more
 * people, with one payer and one balance. Every change of what was paid goes
 * through the ledger, in the same transaction and under a lock on the booking.
 * Locks are always taken in the order flight, package (lockPackage), booking.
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
   * package's for their kind and room type unless staff agreed another one,
   * and it is fixed from then on, like the terms. Infants take no seat.
   */
  async create(packageId: string, dto: CreateUmrahBookingDto, actor: LedgerActor) {
    const people = await this.loadPeople(actor.agencyId, [dto.customerId, ...dto.pilgrims.map((p) => p.customerId)]);
    const rules = await agencyRules(this.prisma, actor.agencyId);

    const { booking, receipt, packageName, discounts, deposit, extended } = await this.prisma.$transaction(async (tx) => {
      const pkg = await lockPackage(tx, packageId, actor.agencyId);
      if (pkg.status !== 'open') throw new ConflictException(say(
        'هذا البرنامج غير مفتوح للتسجيل',
        'Les inscriptions à ce programme ne sont pas ouvertes',
      ));
      const seats = dto.pilgrims.filter((p) => takesSeat(p.kind ?? ADULT)).length;
      this.assertSeatsFree(pkg, seats);
      const already = await tx.pilgrim.findFirst({
        where: { packageId, customerId: { in: dto.pilgrims.map((p) => p.customerId) } },
        select: { customer: { select: { name: true } } },
      });
      if (already) throw new ConflictException(say(
        `${already.customer.name} مسجل في هذه الرحلة من قبل`,
        `${already.customer.name} est déjà inscrit à ce voyage`,
      ));

      const pilgrims = dto.pilgrims.map((p) => {
        const person = people.get(p.customerId)!;
        const traveller = { kind: p.kind ?? ADULT, roomType: p.roomType };
        this.assertAgeFits(pkg, traveller.kind, person);
        const price = p.price === undefined ? packagePrice(pkg, traveller) : money(p.price);
        if (!price) throw new BadRequestException(say(
          `لا يوجد في البرنامج سعر يناسب ${person.name}: اكتب السعر المتفق عليه`,
          `Le programme n’a pas de prix pour ${person.name} : indiquez le prix convenu`,
        ));
        return { packageId, customerId: p.customerId, ...traveller, price, listed: this.listedPrice(pkg, traveller, person, rules.childAgeLimit) };
      });
      // Below the programme's price: a discount (phase 1, piece 3).
      if (pilgrims.some((p) => p.listed && p.price.lt(p.listed))) assertRight(actor, 'price.discount');
      const paidAmount = dto.paidAmount ?? 0;
      const { remaining } = bookingTotals({ pilgrims, cancellationFees: ZERO, paidAmount });
      this.assertPaidWithinTotal(remaining);
      const terms = bookingTerms(null, pkg.terms, rules);
      const deposit = depositFor(terms, pilgrims.map((p) => p.price));
      if (deposit.gt(paidAmount) && !can(actor, 'deposit.waive')) throw new ForbiddenException(say(
        `العربون المطلوب لهذا الحجز هو ${deposit} د.ج. يمكن لمدير تسجيله بمبلغ أقل.`,
        `L’acompte demandé pour cette réservation est de ${deposit} DA. Un responsable peut l’enregistrer avec un montant inférieur.`,
      ));

      const bookedOn = businessDate();
      const balance = balanceDue(terms, pkg.departure, bookedOn);
      const lastDay = balance ?? dayOf(pkg.departure);
      if (dto.instalments) this.assertPlanAllowed(dto.instalments, { left: remaining, open: [], lastDay, actor });
      const plan = dto.instalments?.map(toInstalment)
        ?? propose({ left: remaining, now: less(deposit, paidAmount), count: terms?.payments ?? null, from: bookedOn, until: balance });
      const paidToday = { dueOn: bookedOn, amount: money(paidAmount), paid: money(paidAmount) };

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
          terms: termsColumn(terms),
          createdById: actor.userId,
          pilgrims: { create: pilgrims.map(({ listed: _listed, ...p }) => p) },
          // Nothing to plan once all is paid: the terms date what a higher price would add.
          instalments: { create: plan.length > 0 ? planToStore([paidToday], plan, balance) : [] },
        },
        include: { customer: { select: { name: true } }, package: { select: { name: true } } },
      });
      const entry = await this.recordPaymentChange(tx, actor, created, ZERO, created.paymentMethod);
      return {
        booking: await this.readBack(tx, created.id, rules),
        receipt: await receiptOf(tx, entry),
        packageName: pkg.name,
        deposit,
        /** Accepted by a manager after the last day. */
        extended: plan.filter(({ dueOn }) => lastDay !== null && dueOn > lastDay).map(({ dueOn }) => ({ dueOn, lastDay })).at(-1),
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
          const name = people.get(p.customerId)?.name;
          return say(`${name}: ${p.price} د.ج بدل ${p.listed ?? '—'}`, `${name} : ${p.price} DA au lieu de ${p.listed ?? '—'}`);
        });
        return [
          booked,
          agreed.length > 0 && `${say('سعر خاص: ', 'Prix spécial : ')}${agreed.join(say('، ', ', '))}`,
          deposit.gt(booking.paidAmount) && say(
            `العربون غير كامل: ${booking.paidAmount} د.ج من ${deposit}`,
            `Acompte incomplet : ${booking.paidAmount} DA sur ${deposit}`,
          ),
          extended && say(
            `أجل دفع بعد آخر أجل: ${dayFirst(extended.dueOn)} بدل ${dayFirst(extended.lastDay ?? '—')}`,
            `Paiement accordé après la date limite : ${dayFirst(extended.dueOn)} au lieu de ${dayFirst(extended.lastDay ?? '—')}`,
          ),
        ].filter(Boolean).join('. ');
      },
    );
    return { ...booking, receipt };
  }

  /** Adds an instalment to, or gives a refund from, what the payer has paid. `receipt`: the entry, to print at once. */
  async recordPayment(id: string, dto: UmrahPaymentDto, actor: LedgerActor) {
    const refund = dto.direction === 'refund';
    const rules = await agencyRules(this.prisma, actor.agencyId);
    const { booking, receipt } = await this.prisma.$transaction(async (tx) => {
      const existing = await this.lockBooking(tx, id, actor.agencyId);
      const paidAmount = refund ? existing.paidAmount.minus(dto.amount) : existing.paidAmount.plus(dto.amount);
      if (paidAmount.lt(0)) throw new BadRequestException(say(
        'المبلغ المُرجع يتجاوز ما دفعه العميل',
        'Le remboursement dépasse ce que le client a payé',
      ));
      if (refund) await this.ledger.assertRefundable(tx, { umrahBookingId: id }, existing.paidAmount, dto.amount);
      else this.assertPaidWithinTotal(bookingTotals({ ...existing, paidAmount }).remaining);
      const kept = refund ? keptAfterRefund(existing, dto.amount) : {};
      const { booking, entry } = await this.settle(tx, actor, existing, rules, { paidAmount, ...kept }, dto.method, dto);
      return { booking, receipt: await receiptOf(tx, entry) };
    });
    this.log(
      actor, refund ? 'استرجاع دفعة' : 'دفعة حجز',
      () => {
        const about = `${booking.reference} (${booking.customer.name})`;
        return refund
          ? say(`إرجاع ${dto.amount} د.ج للعميل على حجز العمرة ${about}`, `Remboursement de ${dto.amount} DA sur la réservation Omra ${about}`)
          : say(`دفعة ${dto.amount} د.ج على حجز العمرة ${about}`, `Paiement de ${dto.amount} DA sur la réservation Omra ${about}`);
      },
    );
    return { ...booking, receipt };
  }

  /**
   * Other dates and amounts for what is left to pay. Everyone may, up to the
   * day the terms ask for the balance (or the departure when they do not say);
   * later than that needs 'payment.extend' (decided 2026-12-24).
   */
  async changeInstalments(id: string, dto: InstalmentsDto, actor: { userId: string; agencyId: string; branchId: string | null; rights: readonly Right[] }) {
    const rules = await agencyRules(this.prisma, actor.agencyId);
    const { before, booking } = await this.prisma.$transaction(async (tx) => {
      const existing = await this.lockBooking(tx, id, actor.agencyId);
      const { remaining } = bookingTotals(existing);
      if (remaining.lte(0)) throw new ConflictException(say('لم يبق شيء للدفع في هذا الحجز', 'Il ne reste rien à payer sur cette réservation'));
      const { instalments: current, balanceDue: balance } = bookingPlan(existing, rules);
      const open = openPayments(current);
      await assertUnchanged(tx, actor, id, dto, { instalments: open });
      this.assertPlanAllowed(dto.instalments, { left: remaining, open, lastDay: balance ?? dayOf(existing.package.departure), actor });
      const lines = planToStore(current, dto.instalments.map(toInstalment), balance);
      await tx.umrahInstalment.deleteMany({ where: { bookingId: id } });
      await tx.umrahInstalment.createMany({ data: lines.map((line) => ({ ...line, bookingId: id })) });
      const updated = await this.readBack(tx, id, rules);
      await noteEdit(tx, actor, id, dto, { instalments: open }, { instalments: openPayments(updated.instalments) });
      return { before: open, booking: updated };
    });
    this.log(actor, PAYMENT_DATES_ACTION, () => {
      const plan = (lines: Instalment[]) =>
        lines.length === 0 ? '—' : lines.map(({ dueOn, amount }) => say(`${amount} د.ج في ${dayFirst(dueOn)}`, `${amount} DA le ${dayFirst(dueOn)}`)).join(say('، ', ', '));
      const [from, to] = [plan(before), plan(openPayments(booking.instalments))];
      return say(
        `${booking.reference} (${booking.customer.name}): من [${from}] إلى [${to}]`,
        `${booking.reference} (${booking.customer.name}) : de [${from}] à [${to}]`,
      );
    });
    return booking;
  }

  /**
   * Frees the places of pilgrims who withdraw. The booking itself stays, even
   * when nobody is left on it: it carries the history and any fee kept.
   *
   * The terms say what is kept. Someone who may not refund can still record
   * the withdrawal: nothing is given back, and a manager does it afterwards
   * from the booking's payments. Deciding otherwise needs 'money.refund'.
   */
  async withdraw(id: string, dto: WithdrawPilgrimsDto, actor: LedgerActor) {
    const rules = await agencyRules(this.prisma, actor.agencyId);
    const { booking, names, alone, agreed, added, later } = await this.prisma.$transaction(async (tx) => {
      const existing = await this.lockBooking(tx, id, actor.agencyId);
      const leaving = existing.pilgrims.filter((p) => dto.pilgrimIds.includes(p.id));
      if (leaving.length !== dto.pilgrimIds.length) throw new NotFoundException(say(
        'المعتمر غير موجود في هذا الحجز',
        'Ce pèlerin n’est pas dans cette réservation',
      ));

      assertPaidAsShown(existing, dto.paidAmount);

      const staying = { ...existing, pilgrims: existing.pilgrims.filter((p) => !dto.pilgrimIds.includes(p.id)) };
      const refundable = refundableAfterWithdrawal(staying);
      if (refundable.lt(dto.refundAmount)) {
        throw new BadRequestException(say(
          `أقصى مبلغ يمكن إرجاعه هو ${refundable} د.ج (المدفوع زيادة على سعر الباقين)`,
          `Le remboursement possible est de ${refundable} DA au maximum (ce qui dépasse le prix de ceux qui restent)`,
        ));
      }
      await this.ledger.assertRefundable(tx, { umrahBookingId: id }, existing.paidAmount, dto.refundAmount);

      const terms = bookingTerms(existing.terms, existing.package.terms, rules);
      const claimable = isClaimable((terms ?? rules).claim, staying.pilgrims.length > 0);
      const kept = withdrawalTerms(existing, terms, daysLeft(existing.package.departure, businessDate()));
      const agreed = kept && settleFee(refundable, leaving.reduce((sum, p) => sum.plus(kept.fees[p.id]), ZERO), claimable);
      // Giving money back already says that nothing more is claimed.
      const proposed = dto.refundAmount > 0 ? ZERO : (agreed?.added ?? ZERO);
      const added = dto.addedFee === undefined ? proposed : money(dto.addedFee);
      // Owed to the customer until someone who may refund gives it back.
      const notGiven = agreed && added.isZero() ? less(agreed.refund, dto.refundAmount) : ZERO;
      const later = dto.refundLater === undefined ? notGiven : money(dto.refundLater);
      // Without terms, what goes back is for the customer and staff to agree: anyone may write the promise.
      if (!added.eq(agreed?.added ?? ZERO) || (agreed && !later.eq(notGiven))) assertRight(actor, 'money.refund');
      const givenBack = later.plus(dto.refundAmount);
      if (givenBack.gt(refundable)) throw new BadRequestException(say(
        `أقصى مبلغ يمكن إرجاعه هو ${refundable} د.ج`,
        `Le remboursement possible est de ${refundable} DA au maximum`,
      ));
      if (added.gt(0)) this.assertCanBeAdded(added, { refund: givenBack, refundable, leaving, claimable });

      // Those who travelled with them, in any booking: the database clears the link and keeps the relation, as a trace.
      const alone = await tx.pilgrim.findMany({
        where: { mahramId: { in: dto.pilgrimIds }, id: { notIn: dto.pilgrimIds } },
        select: { customer: { select: { name: true } } },
      });
      await tx.pilgrim.deleteMany({ where: { id: { in: dto.pilgrimIds }, bookingId: id } });
      const method = dto.method ?? existing.paymentMethod;
      return {
        alone: alone.map((p) => p.customer.name),
        booking: (await this.settle(tx, actor, existing, rules, settleWithdrawal(staying, { refund: dto.refundAmount, added, later }), method)).booking,
        names: leaving.map((p) => p.customer.name),
        agreed,
        added,
        later,
      };
    });
    this.log(actor, 'انسحاب معتمر', () =>
      [
        say(
          `انسحاب ${names.join('، ')} من حجز العمرة ${booking.reference}، المسترجع: ${dto.refundAmount} د.ج`,
          `Désistement sur la réservation Omra ${booking.reference} : ${names.join(', ')}, remboursé : ${dto.refundAmount} DA`,
        ),
        alone.length > 0 && say(`بقي دون محرم: ${alone.join('، ')}`, `sans mahram à présent : ${alone.join(', ')}`),
        added.gt(0) && say(`أضيف إلى الفاتورة: ${added} د.ج`, `ajouté à la facture : ${added} DA`),
        later.gt(0) && say(`يبقى للإرجاع: ${later} د.ج`, `reste à rendre : ${later} DA`),
        agreed && !agreed.refund.eq(later.plus(dto.refundAmount)) && say(`حسب الشروط يُرجع للعميل: ${agreed.refund} د.ج`, `selon les conditions, à rembourser : ${agreed.refund} DA`),
        agreed && !agreed.added.eq(added) && say(`حسب الشروط يُضاف: ${agreed.added} د.ج`, `selon les conditions, à ajouter : ${agreed.added} DA`),
      ].filter(Boolean).join(say('، ', ', ')),
    );
    return booking;
  }

  /**
   * One contract can be signed for everyone on a booking: ticks those who have
   * no signed contract yet, or clears them all. Returns everyone on it.
   */
  async signContract(id: string, signed: boolean, actor: { userId: string; agencyId: string; branchId: string | null }) {
    const { reference, changed, pilgrims } = await this.prisma.$transaction(async (tx) => {
      const booking = await this.lockBooking(tx, id, actor.agencyId);
      const changed = booking.pilgrims.filter((p) => (p.contractSignedAt !== null) !== signed);
      await tx.pilgrim.updateMany({
        where: { id: { in: changed.map((p) => p.id) } },
        data: { contractSignedAt: signed ? new Date() : null, contractSignedById: signed ? actor.userId : null },
      });
      const pilgrims = await tx.pilgrim.findMany({ where: { bookingId: id }, include: PILGRIM_INCLUDE });
      return { reference: booking.reference, changed, pilgrims };
    });
    if (changed.length > 0) this.logContract(actor, signed, changed.map((p) => p.customer.name), reference);
    return pilgrims.map(pilgrimView);
  }

  /** Edits a manifest line: kind, type of room, bus, mahram, papers held, or the price agreed. */
  async updatePilgrim(
    id: string,
    dto: UpdatePilgrimDto,
    user: { userId: string; agencyId: string; branchId: string | null; rights: readonly Right[] },
  ) {
    const found = await this.findPilgrim(this.prisma, id, user.agencyId);
    const { childAgeLimit } = await agencyRules(this.prisma, user.agencyId);
    const { before, signed, consent, pilgrim } = await this.prisma.$transaction(async (tx) => {
      // Two people given the last bed at once must wait for each other.
      const pkg = await lockPackage(tx, found.packageId, user.agencyId);
      const booking = dto.price === undefined ? null : await this.lockBooking(tx, found.bookingId, user.agencyId);
      const existing = await this.findPilgrim(tx, id, user.agencyId);

      const kind = dto.kind ?? existing.kind;
      const roomType = dto.roomType ?? existing.roomType;
      if (kind !== existing.kind) {
        this.assertAgeFits(pkg, kind, existing.customer);
        if (takesSeat(kind) && !takesSeat(existing.kind)) this.assertSeatsFree(pkg, 1);
      }

      if (takesBed(kind) && !takesBed(existing.kind)) await this.leaveFullRooms(tx, id);
      if (dto.mahram) await this.assertOnSameTrip(tx, existing, dto.mahram.pilgrimId);
      if (booking) {
        // A discount (phase 1, piece 3): lowered below the programme's price, or once money was recorded, even if cancelled since.
        const price = money(dto.price!);
        const listed = this.listedPrice(pkg, { kind, roomType }, existing.customer, childAgeLimit);
        if (price.lt(existing.price) && ((listed && price.lt(listed)) || booking._count.ledgerEntries > 0)) assertRight(user, 'price.discount');
        const pilgrims = booking.pilgrims.map((p) => (p.id === id ? { price: dto.price! } : p));
        this.assertPaidWithinTotal(bookingTotals({ ...booking, pilgrims }).remaining);
      }
      const signed = tick(dto.contractSigned, existing.contractSignedAt, user.userId);
      const consent = tick(dto.parentalConsent, existing.parentalConsentAt, user.userId);
      return {
        before: existing,
        signed,
        consent,
        pilgrim: await tx.pilgrim.update({
          where: { id },
          data: {
            kind: dto.kind,
            roomType: dto.roomType,
            busNumber: dto.busNumber,
            mahramId: dto.mahram === null ? null : dto.mahram?.pilgrimId,
            mahramRelation: dto.mahram === null ? null : dto.mahram?.relation,
            contractSignedAt: signed?.at,
            contractSignedById: signed?.by,
            parentalConsentAt: consent?.at,
            parentalConsentById: consent?.by,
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
    if (signed) this.logContract(user, signed.at !== null, [pilgrim.customer.name]);
    if (consent) {
      this.log(user, PAPERS_ACTION, () =>
        consent.at
          ? say(`ترخيص الوالدين مستلم: ${pilgrim.customer.name}`, `autorisation parentale reçue : ${pilgrim.customer.name}`)
          : say(`ترخيص الوالدين غير مستلم: ${pilgrim.customer.name}`, `autorisation parentale non reçue : ${pilgrim.customer.name}`),
      );
    }
    return pilgrimView(pilgrim);
  }

  // ---------------------------------------------------------------------------

  /**
   * A plan pays exactly what is left, on days to come. A day already agreed
   * can stay as it is: late, or later than the last day with a manager's word.
   */
  private assertPlanAllowed(
    plan: InstalmentsDto['instalments'],
    { left, open, lastDay, actor }: { left: Money; open: Instalment[]; lastDay: string | null; actor: { rights: readonly Right[] } },
  ) {
    const sum = plan.reduce((total, line) => total.plus(line.amount), ZERO);
    if (!sum.eq(left)) throw new BadRequestException(say(
      `مجموع الدفعات يجب أن يساوي الباقي: ${left} د.ج`,
      `Le total des paiements doit être égal au reste à payer : ${left} DA`,
    ));
    const agreed = new Set(open.map((line) => line.dueOn));
    const now = businessDate();
    if (plan.some(({ dueOn }) => dueOn < now && !agreed.has(dueOn))) throw new BadRequestException(say(
      'تاريخ الدفع لا يمكن أن يكون في الماضي',
      'Une date de paiement ne peut pas être passée',
    ));
    if (lastDay === null || can(actor, 'payment.extend')) return;
    if (plan.some(({ dueOn }) => dueOn > lastDay && !agreed.has(dueOn))) throw new ForbiddenException(say(
      `آخر أجل للدفع هو ${dayFirst(lastDay)}. يمكن لمدير منح أجل بعده.`,
      `La date limite est le ${dayFirst(lastDay)}. Un responsable peut accorder un délai plus long.`,
    ));
  }

  /**
   * A fee joins the bill only when the payments do not cover it, when the
   * agency claims it, and never beyond the price of those who leave.
   */
  private assertCanBeAdded(
    added: Money,
    { refund, refundable, leaving, claimable }: { refund: Money; refundable: Money; leaving: LockedBooking['pilgrims']; claimable: boolean },
  ) {
    if (!claimable) throw new BadRequestException(say(
      'لا يمكن إضافة مبلغ إلى الفاتورة: لم يبق أحد في الحجز، أو أن الوكالة لا تطالب به',
      'Rien ne peut être ajouté à la facture : plus personne n’est sur la réservation, ou l’agence ne le réclame pas',
    ));
    if (refund.gt(0)) throw new BadRequestException(say(
      'لا يمكن إرجاع مبلغ وإضافة آخر إلى الفاتورة في الوقت نفسه',
      'Impossible de rembourser et d’ajouter un montant à la facture en même temps',
    ));
    const most = leaving.reduce((sum, p) => sum.plus(p.price), ZERO).minus(refundable);
    if (added.gt(most)) throw new BadRequestException(say(
      `أقصى مبلغ يمكن إضافته هو ${most} د.ج (سعر المنسحبين)`,
      `Le montant ajouté est de ${most} DA au maximum (le prix de ceux qui partent)`,
    ));
  }

  /**
   * The programme's price for this person, which a discount is measured
   * against: the one their age calls for, when it is higher than the kind
   * chosen by staff. Null when the programme sells neither.
   */
  private listedPrice(pkg: LockedPackage, traveller: Traveller, { dateOfBirth }: Person, childAgeLimit: number) {
    const age = dateOfBirth ? ageOn(dateOfBirth, pkg.returnDate ?? pkg.departure ?? today()) : null;
    return packagePrice(pkg, { ...traveller, kind: kindForAge(traveller.kind, age, childAgeLimit) }) ?? packagePrice(pkg, traveller);
  }

  /** From their second birthday airlines give a child a seat: registered as an infant, they would take one nobody counted. */
  private assertAgeFits(pkg: LockedPackage, kind: string, { name, dateOfBirth }: Person) {
    if (kind !== 'infant' || !dateOfBirth || ageOn(dateOfBirth, pkg.departure ?? today()) < INFANT_AGE_LIMIT) return;
    throw new BadRequestException(say(
      `${name} يبلغ سنتين أو أكثر عند الانطلاق ويحتاج إلى مقعد: اختر «طفل»`,
      `${name} aura au moins 2 ans au départ et doit avoir une place : choisissez « Enfant »`,
    ));
  }

  /** The programme's own seats, then those of its plane, which other programmes may be selling too. */
  private assertSeatsFree(pkg: LockedPackage, needed: number) {
    const free = Math.max(pkg.capacity - pkg.booked, 0);
    if (needed > free) throw new ConflictException(say(
      `لا توجد مقاعد كافية في الرحلة (المقاعد المتبقية: ${free})`,
      `Il n’y a pas assez de places (places restantes : ${free})`,
    ));
    const onFlight = freeOnFlight(pkg.flight);
    if (onFlight !== null && needed > onFlight) throw new ConflictException(say(
      `لا توجد مقاعد كافية على الطائرة (المقاعد المتبقية لكل برامج هذه الرحلة الجوية: ${onFlight})`,
      `Il n’y a pas assez de places dans l’avion (places restantes pour tous les programmes de ce vol : ${onFlight})`,
    ));
  }

  /** The files of the people involved, after checking they are this agency's and not blacklisted. */
  private async loadPeople(agencyId: string, ids: string[]): Promise<Map<string, Person>> {
    const unique = [...new Set(ids)];
    const customers = await this.prisma.customer.findMany({
      where: { id: { in: unique }, agencyId },
      select: { id: true, name: true, dateOfBirth: true, tags: true },
    });
    // Same message for "missing" and "other agency": ids of other tenants cannot be probed.
    if (customers.length !== unique.length) throw new BadRequestException(say('العميل غير موجود', 'Client introuvable'));
    const blocked = customers.find(isBanned);
    if (blocked) throw new ConflictException(say(
      `لا يمكن الحجز: العميل (${blocked.name}) مدرج في القائمة السوداء`,
      `Réservation impossible : le client (${blocked.name}) est sur la liste noire`,
    ));
    return new Map(customers.map((c) => [c.id, c]));
  }

  /** A child who shared a bed needs one now: they give up their place in each room that has none left. */
  private async leaveFullRooms(tx: Prisma.TransactionClient, pilgrimId: string) {
    const places = await tx.umrahRoomPlace.findMany({
      where: { pilgrimId },
      select: { stayId: true, room: { select: { roomType: true, places: { select: { pilgrim: { select: { kind: true } } } } } } },
    });
    const full = places.filter(({ room }) => freeBeds(room.roomType, room.places.map((place) => place.pilgrim)) < 1);
    await tx.umrahRoomPlace.deleteMany({ where: { pilgrimId, stayId: { in: full.map(({ stayId }) => stayId) } } });
  }

  /** A mahram travels on the same programme. Their line is held until the link is saved: they cannot withdraw in between. */
  private async assertOnSameTrip(tx: Prisma.TransactionClient, pilgrim: { id: string; packageId: string }, mahramId: string) {
    const found = await tx.$queryRaw<unknown[]>`
      SELECT "id" FROM "Pilgrim"
      WHERE "id" = ${mahramId} AND "packageId" = ${pilgrim.packageId} AND "id" <> ${pilgrim.id} FOR KEY SHARE`;
    if (found.length === 0) throw new BadRequestException(say(
      'المحرم يجب أن يكون شخصاً آخر مسجلاً في هذا البرنامج',
      'Le mahram doit être une autre personne inscrite à ce programme',
    ));
  }

  /** A pilgrim of one of this agency's packages. */
  private async findPilgrim(db: Pick<Prisma.TransactionClient, 'pilgrim'>, id: string, agencyId: string) {
    const pilgrim = await db.pilgrim.findFirst({
      where: { id, package: { agencyId } },
      include: { customer: { select: { name: true, dateOfBirth: true } } },
    });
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
    rules: CancellationRules,
    balance: { paidAmount: MoneyInput } & Partial<KeptMoney>,
    method: string | null,
    about?: PaymentAbout,
  ) {
    const updated = await tx.umrahBooking.update({
      where: { id: existing.id },
      // The last method used: the default for the next payment or refund.
      data: { ...balance, paymentMethod: method },
      include: { customer: { select: { name: true } } },
    });
    const entry = await this.recordPaymentChange(tx, actor, { ...updated, package: existing.package }, existing.paidAmount, method, about);
    return { booking: await this.readBack(tx, existing.id, rules), entry };
  }

  /** The booking as the API returns it, after its ledger entry was written. */
  private async readBack(tx: Prisma.TransactionClient, id: string, rules: CancellationRules) {
    return bookingView(await tx.umrahBooking.findUniqueOrThrow({ where: { id }, include: BOOKING_INCLUDE }), rules);
  }

  private recordPaymentChange(
    tx: Prisma.TransactionClient,
    actor: LedgerActor,
    booking: { id: string; reference: string; customerId: string; paidAmount: MoneyInput; customer: { name: string }; package: { name: string } },
    previous: MoneyInput,
    method: string | null,
    { note, alreadyCounted }: PaymentAbout = {},
  ) {
    const about = () => `${booking.customer.name} - ${say('رحلة:', 'voyage :')} ${booking.package.name}`;
    return this.ledger.recordPaymentChange(tx, actor, {
      alreadyCounted,
      source: 'umrah',
      previous,
      current: booking.paidAmount,
      incomeCategory: INCOME_CATEGORY,
      method: method ?? DEFAULT_METHOD,
      notes: {
        payment: () => `${say('دفعة حجز عمرة:', 'Paiement de réservation Omra :')} ${about()}`,
        refund: () => `${say('إرجاع المال للعميل، حجز عمرة:', 'Remboursement de réservation Omra :')} ${about()} (${booking.reference})`,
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

  private logContract(actor: { userId: string; agencyId: string; branchId: string | null }, signed: boolean, names: string[], reference?: string) {
    this.log(actor, PAPERS_ACTION, () => {
      const who = [names.join(say('، ', ', ')), reference && `(${reference})`].filter(Boolean).join(' ');
      return signed ? say(`عقد موقّع: ${who}`, `contrat signé : ${who}`) : say(`عقد غير موقّع: ${who}`, `contrat non signé : ${who}`);
    });
  }

  private log(actor: { userId: string; agencyId: string; branchId: string | null }, action: string, details: LogDetails) {
    this.activityService
      .logAction(actor.userId, actor.agencyId, actor.branchId, action, details)
      .catch((error: unknown) => this.logger.warn(`Activity log failed: ${String(error)}`));
  }
}
