import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ActivityService, type LogDetails } from '../activity/activity.service.js';
import { assertOpenBranch } from '../common/auth/open-branch.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ReadScope, scopeWhere } from '../common/auth/scope.js';
import { LedgerActor, LedgerService } from '../finance/ledger.service.js';
import { assertPaidAsShown } from '../finance/paid-moved.js';
import { receiptOf } from '../finance/receipt.js';
import { assertRight, can } from '../common/auth/rights.js';
import { isAgencyAdmin } from '../common/auth/roles.js';
import { assertMayBook, isBanned } from '../customers/banned.js';
import { less } from '../umrah/umrah-rules.js';
import {
  BookingPaymentDto,
  CancelBookingDto,
  CreateBookingDto,
  ListBookingsQueryDto,
  UpdateBookingDto,
} from './dto/booking.dto.js';
import {
  bookingTypeName,
  expectedPayments,
  isDiscount,
  lastDayToPay,
  payBeforeProblem,
  paymentStatusOf,
  periodRange,
  salesCategory,
  type PayDates,
} from './booking-rules.js';
import { FILE_SUMMARY, FilesService, replacedFile } from '../files/files.service.js';
import { MoneyInput, ZERO, money } from '../common/money.js';
import { assertUnchanged, noteEdit } from '../common/saving/record-edits.js';
import { describeChanges, moneyChange } from '../common/changes.js';
import type { AuthUser } from '../common/auth/auth-user.js';
import { addDays, businessDate, businessDayStart, dateOnly, dayFirst, dayOf, endsBeforeStart } from '../common/dates.js';
import { PAYMENT_DATES_ACTION, dueOf } from '../common/payment-due.js';
import { pageArgs, type Page } from '../common/pagination.js';
import { nextReference } from '../common/references.js';
import { later, say } from '../common/i18n/language.js';

/** Returned with a booking: attachment metadata (bytes come from GET /files/:id), who made it, and its journal entries. */
const BOOKING_DETAILS = {
  attachmentFile: { select: FILE_SUMMARY },
  createdBy: { select: { id: true, name: true } },
  ledgerEntries: { where: { status: 'pending' }, select: { amount: true } },
  _count: { select: { ledgerEntries: true } },
  customer: { select: { tags: true, phone: true } },
} as const satisfies Prisma.GeneralBookingInclude;

/**
 * - `pendingAmount`: the part of `paidAmount` the bank has not cleared yet.
 * - `everPaid`: money was recorded on it, even if all of it was refunded
 *   since. Such a booking is cancelled, never deleted.
 * - `late` and `next`: what is still owed, once its last day to pay is past,
 *   or before.
 * - `customerBanned`: the customer is on the blacklist today.
 * - `customerPhone`: the number on their file, for a booking that has none.
 */
const bookingView = ({ ledgerEntries, _count, customer, ...booking }: Prisma.GeneralBookingGetPayload<{ include: typeof BOOKING_DETAILS }>) => ({
  ...booking,
  pendingAmount: ledgerEntries.reduce((sum, entry) => sum.plus(entry.amount), ZERO),
  everPaid: _count.ledgerEntries > 0 || booking.paidAmount.gt(0),
  customerBanned: customer !== null && isBanned(customer),
  customerPhone: customer?.phone ?? null,
  ...dueOf(expectedPayments(booking), businessDate()),
});

/** The light fields the dashboard and the navbar search need. */
const BOOKING_SUMMARY = {
  id: true,
  reference: true,
  customerId: true,
  customerName: true,
  phone: true,
  type: true,
  pnr: true,
  date: true,
  status: true,
  amount: true,
  paidAmount: true,
  createdAt: true,
} as const satisfies Prisma.GeneralBookingSelect;

/** What someone of another branch reads of a booking they received money for. */
const summaryOf = (booking: ReturnType<typeof bookingView>) =>
  Object.fromEntries(Object.keys(BOOKING_SUMMARY).map((field) => [field, booking[field as keyof typeof BOOKING_SUMMARY]]));

const REFUND_TOO_HIGH = later('المبلغ المُرجع يتجاوز ما دفعه العميل', 'Le remboursement dépasse ce que le client a payé');
const BANNED_ACCEPTED = later('قُبل الحجز رغم أن العميل في القائمة السوداء', 'accepté bien que le client soit sur la liste noire');

/** Said with a payment: see BookingPaymentDto. */
type PaymentAbout = Partial<Pick<BookingPaymentDto, 'note' | 'alreadyCounted'>>;

/** How far ahead the home page looks at who travels. */
const DEPARTURE_DAYS = 7;

/** Payment method when none was recorded. */
const DEFAULT_METHOD = 'Cash';

type StoredBooking = Prisma.GeneralBookingGetPayload<object>;

const payDatesOf = ({ payBefore, date }: Pick<StoredBooking, 'payBefore' | 'date'>): PayDates => ({ payBefore: dayOf(payBefore), date: dayOf(date) });

@Injectable()
export class BookingsService {
  private readonly logger = new Logger(BookingsService.name);

  constructor(
    private prisma: PrismaService,
    private activityService: ActivityService,
    private filesService: FilesService,
    private ledger: LedgerService,
  ) {}

  async create(dto: CreateBookingDto, branchId: string | null, user: AuthUser) {
    const { agencyId, userId } = user;
    this.assertMayPrice(user, Boolean(dto.cost), { amount: dto.amount ?? 0, cost: dto.cost ?? 0 });
    const customer = dto.customerId ? await this.customerOf(dto.customerId, agencyId) : null;
    const acceptedBanned = customer !== null && assertMayBook(user, customer, dto.acceptBanned);
    if (branchId) await assertOpenBranch(this.prisma, branchId, agencyId);
    const amount = dto.amount ?? 0;
    const paidAmount = dto.paidAmount ?? 0;
    this.assertPaidWithinPrice(amount, paidAmount);
    this.assertDatesInOrder(dateOnly(dto.date), dateOnly(dto.returnDate));
    const payDates = { payBefore: dto.payBefore ?? null, date: dto.date ?? null };
    const extended = this.assertPayBefore(user, payDates, null);
    const attachment = await this.filesService.prepareLink(agencyId, 'booking_attachment', dto.attachmentFileId, null);

    // Booking, its number and its payment are written together, or not at all.
    const { booking, receipt } = await this.prisma.$transaction(async (tx) => {
      const created = await tx.generalBooking.create({
        data: {
          ...this.toData(dto),
          customerName: dto.customerName,
          type: dto.type,
          reference: await nextReference(tx, 'B', agencyId),
          paidAmount,
          paymentStatus: paymentStatusOf(amount, paidAmount),
          paymentMethod: paidAmount > 0 ? (dto.paymentMethod ?? DEFAULT_METHOD) : null,
          agencyId,
          branchId,
          createdById: userId,
          attachmentFileId: attachment.value,
        },
      });

      // Dated today (the day the money is received), not the travel date.
      const entry = await this.recordPaymentChange(tx, this.actorFor(user, branchId), created, ZERO, created.paymentMethod);
      return { booking: await this.readBack(tx, created.id), receipt: await receiptOf(tx, entry) };
    });

    this.logActivity(userId, agencyId, branchId, 'حجز جديد', () =>
      [
        say(`تم تسجيل الحجز ${booking.reference} للعميل ${booking.customerName}`, `Réservation ${booking.reference} pour ${booking.customerName}`),
        extended && say(
          `أجل الدفع ${dayFirst(payDates.payBefore ?? '—')} بعد تاريخ السفر ${dayFirst(payDates.date ?? '—')}`,
          `Paiement accordé jusqu’au ${dayFirst(payDates.payBefore ?? '—')}, après le voyage du ${dayFirst(payDates.date ?? '—')}`,
        ),
        acceptedBanned && BANNED_ACCEPTED(),
      ].filter(Boolean).join('. '),
    );
    return { ...booking, receipt };
  }

  /** One page of bookings, newest first unless another order is asked for. */
  async findPage(scope: ReadScope, query: ListBookingsQueryDto): Promise<Page<unknown>> {
    const where = this.listWhere(scope, query);
    const direction = query.direction ?? 'desc';
    const [items, total] = await this.prisma.$transaction([
      this.prisma.generalBooking.findMany({
        where,
        include: BOOKING_DETAILS,
        orderBy: [
          // Bookings with no travel date go last either way.
          query.sort === 'date' ? { date: { sort: direction, nulls: 'last' } } : { [query.sort ?? 'createdAt']: direction },
          // id breaks ties, so rows never move between pages.
          { id: 'asc' },
        ],
        ...pageArgs(query),
      }),
      this.prisma.generalBooking.count({ where }),
    ]);
    return { items: items.map(bookingView), total, page: query.page, pageSize: query.pageSize };
  }

  /** Every booking in scope, light fields only, newest first. */
  findSummary(scope: ReadScope) {
    return this.prisma.generalBooking.findMany({
      where: scopeWhere(scope),
      select: BOOKING_SUMMARY,
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
    });
  }

  /**
   * The numbers on top of the bookings page, counted by the database.
   * Cancelled bookings owe nothing: what was kept on them is a fee.
   */
  async stats(scope: ReadScope, now = new Date()) {
    const where = scopeWhere(scope);
    const today = businessDate(now);
    const [bookedToday, pending, open, unpaid] = await this.prisma.$transaction([
      this.prisma.generalBooking.count({ where: { ...where, createdAt: { gte: businessDayStart(today) } } }),
      this.prisma.generalBooking.count({ where: { ...where, status: 'pending' } }),
      this.prisma.generalBooking.aggregate({
        where: { ...where, status: { not: 'cancelled' } },
        _sum: { amount: true, paidAmount: true },
      }),
      // Late starts the day after the last day to pay (the travel date when none was agreed).
      this.prisma.generalBooking.findMany({
        where: {
          ...where,
          status: { not: 'cancelled' },
          paymentStatus: { not: 'paid' },
          OR: [{ payBefore: { lt: dateOnly(today) } }, { payBefore: null, date: { lt: dateOnly(today) } }],
        },
        select: { status: true, amount: true, paidAmount: true, payBefore: true, date: true },
      }),
    ]);
    return {
      bookedToday,
      pending,
      outstanding: money(open._sum.amount ?? 0).minus(open._sum.paidAmount ?? 0),
      late: unpaid.reduce((sum, booking) => sum.plus(dueOf(expectedPayments(booking), today).late?.amount ?? 0), ZERO),
    };
  }

  /**
   * The bookings that leave within DEPARTURE_DAYS days, today included, for the home
   * page: what is left to pay, and the passport on the customer's file, which
   * many countries refuse in its last six months.
   */
  async departures(scope: ReadScope, now = new Date()) {
    const today = businessDate(now);
    const bookings = await this.prisma.generalBooking.findMany({
      where: { ...scopeWhere(scope), status: { not: 'cancelled' }, date: { gte: dateOnly(today), lte: dateOnly(addDays(today, DEPARTURE_DAYS)) } },
      select: {
        id: true,
        reference: true,
        customerId: true,
        customerName: true,
        type: true,
        destination: true,
        date: true,
        returnDate: true,
        status: true,
        amount: true,
        paidAmount: true,
        customer: { select: { passportExpiry: true, passportRenewing: true } },
      },
      orderBy: [{ date: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
    });
    return bookings.map(({ amount, paidAmount, customer, ...booking }) => ({
      ...booking,
      remaining: amount.minus(paidAmount),
      passportExpiry: customer?.passportExpiry ?? null,
      passportRenewing: customer?.passportRenewing ?? false,
    }));
  }

  async findOne(id: string, scope: ReadScope) {
    const booking = await this.prisma.generalBooking.findFirst({
      where: { id, ...scopeWhere(scope) },
      include: BOOKING_DETAILS,
    });
    if (!booking) throw new NotFoundException(say('الحجز غير موجود', 'Réservation introuvable'));
    return bookingView(booking);
  }

  /**
   * Edits the booking itself. Money already received is not touched, but a
   * new price can change the payment status. A cancelled booking is reopened
   * by setting its status back to confirmed or pending: the cost it had comes
   * back, and nothing is owed to the customer any more. A new price, cost or
   * last day to pay is recorded in the activity log with the old one. With
   * `base`, never over a colleague's change (docs/SAVING.md).
   */
  async update(id: string, dto: UpdateBookingDto, scope: ReadScope, user: AuthUser) {
    const found = await this.findInScope(this.prisma, id, scope);
    const newCustomer = dto.customerId ? await this.customerOf(dto.customerId, scope.agencyId) : null;
    const attachment = await this.filesService.prepareLink(
      scope.agencyId, 'booking_attachment', dto.attachmentFileId, found.attachmentFileId,
    );

    const { before, booking, reopened, acceptedBanned } = await this.prisma.$transaction(async (tx) => {
      // Read again under a lock: a payment may have arrived meanwhile.
      const existing = await this.lockInScope(tx, id, scope);
      const stored = await this.readBack(tx, id);
      await assertUnchanged(tx, user, id, dto, stored);
      const amount = dto.amount ?? existing.amount;
      const wasCancelled = existing.status === 'cancelled';
      const reopened = wasCancelled && dto.status !== undefined;
      const costChanged = dto.cost !== undefined && !existing.cost.eq(dto.cost);
      // What it costs while it runs: once cancelled, its cost is only what the supplier kept.
      const cost = costChanged ? dto.cost! : ((wasCancelled ? existing.costBeforeCancel : null) ?? existing.cost);
      const repriced = costChanged || reopened || (dto.amount !== undefined && !existing.amount.eq(dto.amount));
      this.assertMayPrice(user, costChanged, repriced ? { amount, cost } : null, stored);
      const sameCustomer = newCustomer === null || dto.customerId === existing.customerId;
      const customer = !sameCustomer ? newCustomer : reopened && existing.customerId ? await this.customerOf(existing.customerId, scope.agencyId) : null;
      const acceptedBanned = customer !== null && assertMayBook(user, customer, dto.acceptBanned);
      this.assertPaidWithinPrice(amount, existing.paidAmount);
      this.assertDatesInOrder(
        dto.date === undefined ? existing.date : dateOnly(dto.date),
        dto.returnDate === undefined ? existing.returnDate : dateOnly(dto.returnDate),
      );
      // Once all is paid, the date no longer matters.
      if (money(amount).gt(existing.paidAmount)) {
        const stored = payDatesOf(existing);
        const { payBefore = stored.payBefore, date = stored.date } = dto;
        this.assertPayBefore(user, { payBefore, date }, stored);
      }
      const updated = await tx.generalBooking.update({
        where: { id },
        data: {
          ...this.toData(dto),
          ...(reopened && { cost, costBeforeCancel: null, refundDue: 0 }),
          customerName: dto.customerName,
          paymentStatus: paymentStatusOf(amount, existing.paidAmount),
          attachmentFileId: attachment.value,
        },
        include: BOOKING_DETAILS,
      });
      await noteEdit(tx, user, id, dto, stored, updated);
      return { before: existing, booking: updated, reopened, acceptedBanned };
    });
    if (reopened || acceptedBanned) {
      this.logActivity(user.userId, user.agencyId, booking.branchId, reopened ? 'إعادة فتح حجز' : 'عميل محظور', () => [
        `${booking.reference} (${booking.customerName})`,
        before.refundDue.gt(0) && say(`كان يجب إرجاع ${before.refundDue} د.ج للعميل`, `${before.refundDue} DA devaient être rendus au client`),
        acceptedBanned && BANNED_ACCEPTED(),
      ].filter(Boolean).join('. '));
    }
    const changes = describeChanges(`${booking.reference} (${booking.customerName})`, [
      moneyChange(later('السعر', 'prix'), before.amount, booking.amount),
      moneyChange(later('التكلفة', 'coût'), before.cost, booking.cost),
    ]);
    if (changes) this.logActivity(user.userId, user.agencyId, booking.branchId, 'تعديل سعر حجز', changes);
    const [oldDates, newDates] = [payDatesOf(before), payDatesOf(booking)];
    if (oldDates.payBefore !== newDates.payBefore) {
      const [from, to] = [oldDates, newDates].map((dates) => dayFirst(lastDayToPay(dates) ?? '—'));
      this.logActivity(user.userId, user.agencyId, booking.branchId, PAYMENT_DATES_ACTION, () => say(
        `${booking.reference} (${booking.customerName}): آخر أجل للدفع ${to} (كان ${from})`,
        `${booking.reference} (${booking.customerName}) : à payer avant le ${to} (c’était ${from})`,
      ));
    }
    await this.filesService.discard([replacedFile(attachment.value, before.attachmentFileId)]);
    return bookingView(booking);
  }

  /**
   * Adds a payment to, or takes a refund from, what the customer has paid,
   * and writes it in the ledger with its own method (step 14: instalments in
   * cash and by transfer must reach the till correctly). A branch may receive
   * money for another one's booking (decided 2026-12-27): the entry is filed
   * where the money is, and the answer holds only the booking's summary.
   * `receipt`: the entry, to print at once.
   */
  async recordPayment(id: string, dto: BookingPaymentDto, scope: ReadScope, user: AuthUser) {
    const refund = dto.direction === 'refund';
    const { booking, receipt, receivedIn } = await this.prisma.$transaction(async (tx) => {
      const existing = await this.lockInScope(tx, id, refund ? scope : { agencyId: scope.agencyId });
      if (!refund && existing.status === 'cancelled') {
        throw new ConflictException(say(
          'الحجز ملغى؛ أعد فتحه أولاً لتسجيل دفعة',
          'La réservation est annulée ; rouvrez-la avant d’enregistrer un paiement',
        ));
      }
      if (refund) await this.assertRefundWithinPaid(tx, existing, dto.amount);
      const paidAmount = refund ? existing.paidAmount.minus(dto.amount) : existing.paidAmount.plus(dto.amount);
      // Also refuses paying more than what is still due.
      if (!refund) this.assertPaidWithinPrice(existing.amount, paidAmount);
      // What is given back settles a promise first.
      const changes = refund ? { refundDue: less(existing.refundDue, dto.amount) } : {};
      const { booking, entry } = await this.settle(tx, existing, paidAmount, dto.method, user, changes, dto);
      const elsewhere = entry?.branchId && entry.branchId !== existing.branchId;
      return {
        booking,
        receipt: await receiptOf(tx, entry),
        receivedIn: elsewhere ? await tx.branch.findUniqueOrThrow({ where: { id: entry.branchId! }, select: { name: true } }) : null,
      };
    });
    this.logActivity(
      user.userId, user.agencyId, booking.branchId,
      refund ? 'استرجاع دفعة' : 'دفعة حجز',
      () => {
        const about = `${booking.reference} (${booking.customerName})`;
        return refund
          ? say(`إرجاع ${dto.amount} د.ج للعميل على الحجز ${about}`, `Remboursement de ${dto.amount} DA sur la réservation ${about}`)
          : [
              say(`دفعة ${dto.amount} د.ج على الحجز ${about}`, `Paiement de ${dto.amount} DA sur la réservation ${about}`),
              receivedIn && say(`استُلمت في فرع ${receivedIn.name}`, `reçu à la succursale ${receivedIn.name}`),
            ].filter(Boolean).join(say('، ', ', '));
      },
    );
    const mine = scope.branchId === undefined || scope.branchId === booking.branchId;
    return { ...(mine ? booking : summaryOf(booking)), receipt };
  }

  /**
   * Cancels a booking. `refundAmount` (0 to all that was paid) goes back to
   * the customer through the ledger; the rest stays paid as a cancellation
   * fee (decided 2026-12-15). `refundLater` is promised to the customer and
   * stays written on the booking: anyone may promise, only a manager gives.
   *
   * What the cancellation cost the agency becomes the booking's cost, for the
   * profit report (piece 4): `supplierKept` when given; otherwise nothing for
   * a booking still pending, never confirmed with the supplier, while a
   * confirmed one keeps its cost, so the profit is never overstated.
   */
  async cancel(id: string, dto: CancelBookingDto, scope: ReadScope, user: AuthUser) {
    if (dto.supplierKept !== undefined) assertRight(user, 'booking.cost');
    const promised = dto.refundLater ?? 0;
    const { booking, kept } = await this.prisma.$transaction(async (tx) => {
      const existing = await this.lockInScope(tx, id, scope);
      if (existing.status === 'cancelled') throw new ConflictException(say('الحجز ملغى من قبل', 'La réservation est déjà annulée'));
      assertPaidAsShown(existing, dto.paidAmount);
      await this.assertRefundWithinPaid(tx, existing, dto.refundAmount);
      const paidAmount = existing.paidAmount.minus(dto.refundAmount);
      if (paidAmount.lt(promised)) throw new BadRequestException(REFUND_TOO_HIGH());
      const method = dto.method ?? existing.paymentMethod;
      const kept = dto.supplierKept ?? (existing.status === 'pending' ? 0 : undefined);
      // The cost comes back if the booking is reopened.
      const changes = { status: 'cancelled', cost: kept, costBeforeCancel: existing.cost, refundDue: promised };
      const { booking } = await this.settle(tx, existing, paidAmount, method, user, changes);
      return { booking, kept };
    });
    this.logActivity(
      user.userId, user.agencyId, booking.branchId, 'إلغاء حجز',
      () => {
        const promisedText = promised > 0 ? say(`، يبقى للإرجاع: ${promised} د.ج`, `, reste à rendre : ${promised} DA`) : '';
        const fee = booking.paidAmount.minus(promised);
        const feeText = fee.gt(0) ? say(`، احتفظت الوكالة بـ ${fee} د.ج`, `, conservé par l’agence : ${fee} DA`) : '';
        const keptText = kept === undefined ? '' : say(`، احتفظ المورد بـ ${kept} د.ج`, `, retenu par le fournisseur : ${kept} DA`);
        return say(
          `تم إلغاء الحجز ${booking.reference} (${booking.customerName})، المسترجع: ${dto.refundAmount} د.ج${promisedText}${feeText}${keptText}`,
          `Réservation ${booking.reference} annulée (${booking.customerName}), remboursé : ${dto.refundAmount} DA${promisedText}${feeText}${keptText}`,
        );
      },
    );
    return booking;
  }

  /**
   * Deletes a booking entered by mistake. One that ever had money on it is
   * history, even fully refunded: it can only be cancelled (decided
   * 2026-12-20; the database refuses too).
   */
  async remove(id: string, scope: ReadScope, user: AuthUser) {
    const deleted = await this.prisma.$transaction(async (tx) => {
      // Locked: no payment can arrive between the check and the deletion.
      await this.lockInScope(tx, id, scope);
      const { everPaid, reference } = await this.readBack(tx, id);
      if (everPaid) throw new ConflictException(say(
        `سُجّلت مدفوعات على الحجز ${reference}، فلا يمكن حذفه: ألغِه ليبقى في السجل`,
        `Des paiements ont été enregistrés sur la réservation ${reference} : elle ne peut pas être supprimée. Annulez-la, elle restera dans l’historique`,
      ));
      return tx.generalBooking.delete({ where: { id } });
    });
    this.logActivity(user.userId, user.agencyId, deleted.branchId, 'حذف حجز', () => {
      const about = `${deleted.reference} (${deleted.customerName})`;
      return say(`تم حذف الحجز ${about}`, `Réservation ${about} supprimée`);
    });
    await this.filesService.discard([deleted.attachmentFileId]);
    return deleted;
  }

  // ---------------------------------------------------------------------------

  private listWhere(scope: ReadScope, query: ListBookingsQueryDto): Prisma.GeneralBookingWhereInput {
    const where: Prisma.GeneralBookingWhereInput = {
      ...scopeWhere(scope),
      type: query.type,
      status: query.status,
      paymentStatus: query.paymentStatus,
      refundDue: query.toGiveBack && { gt: 0 },
    };
    // "Unpaid" and "partly paid" are for chasing money; cancelled bookings
    // owe none, so they only show when asked for by status.
    if (!query.status && (query.paymentStatus === 'unpaid' || query.paymentStatus === 'partial')) {
      where.status = { not: 'cancelled' };
    }
    if (query.period) {
      const dateField = query.dateField ?? 'travel';
      const { from, to } = periodRange(query.period, dateField, businessDate());
      if (dateField === 'travel') where.date = { gte: dateOnly(from), lte: dateOnly(to) };
      else where.createdAt = { gte: businessDayStart(from), lt: businessDayStart(addDays(to, 1)) };
    }
    if (query.search) {
      const contains = { contains: query.search, mode: 'insensitive' as const };
      // `id` too: receipts printed before step 14 carry it as the booking number.
      where.OR = (['reference', 'customerName', 'phone', 'pnr', 'destination', 'provider', 'id'] as const).map((field) => ({
        [field]: contains,
      }));
    }
    return where;
  }

  /** Saves a new "amount paid" with its status and ledger entry. */
  private async settle(
    tx: Prisma.TransactionClient,
    existing: StoredBooking,
    paidAmount: MoneyInput,
    method: string | null,
    user: AuthUser,
    changes: Pick<Prisma.GeneralBookingUncheckedUpdateInput, 'status' | 'cost' | 'costBeforeCancel' | 'refundDue'> = {},
    about: PaymentAbout = {},
  ) {
    const updated = await tx.generalBooking.update({
      where: { id: existing.id },
      data: {
        ...changes,
        paidAmount,
        paymentStatus: paymentStatusOf(existing.amount, paidAmount),
        // The last method used: the default for the next payment or refund.
        paymentMethod: method,
      },
    });
    const entry = await this.recordPaymentChange(tx, this.actorFor(user, existing.branchId), updated, existing.paidAmount, method, about);
    return { booking: await this.readBack(tx, existing.id), entry };
  }

  /** The booking as the API returns it, after its ledger entry was written. */
  private async readBack(tx: Prisma.TransactionClient, id: string) {
    return bookingView(await tx.generalBooking.findUniqueOrThrow({ where: { id }, include: BOOKING_DETAILS }));
  }

  /**
   * Loads a booking the caller may see (agency, and branch for staff).
   * No closed-shift lock: corrections never rewrite past ledger entries, they
   * add new ones in the current shift, so a closed shift's totals are safe.
   */
  private async findInScope(
    db: Pick<Prisma.TransactionClient, 'generalBooking'>,
    id: string,
    scope: ReadScope,
  ): Promise<StoredBooking> {
    const booking = await db.generalBooking.findFirst({ where: { id, ...scopeWhere(scope) } });
    if (!booking) throw new NotFoundException(say('الحجز غير موجود', 'Réservation introuvable'));
    return booking;
  }

  /**
   * Same, holding the row until the transaction ends, so two payments taken
   * at once are added one after the other instead of one overwriting the other.
   */
  private async lockInScope(tx: Prisma.TransactionClient, id: string, scope: ReadScope) {
    await tx.$queryRaw`SELECT "id" FROM "GeneralBooking" WHERE "id" = ${id} AND "agencyId" = ${scope.agencyId} FOR UPDATE`;
    return this.findInScope(tx, id, scope);
  }

  /** The user moving the money: their own branch, or the booking's when they have none; an admin's open till comes first (tillFor). */
  private actorFor(user: AuthUser, bookingBranchId: string | null): LedgerActor {
    const { userId, agencyId, rights, refundLimit } = user;
    return { userId, agencyId, rights, refundLimit, branchId: user.branchId ?? bookingBranchId, anyBranch: isAgencyAdmin(user) };
  }

  /** Ledger entry for a change of what the customer has paid on this booking. */
  private recordPaymentChange(
    tx: Prisma.TransactionClient,
    actor: LedgerActor,
    booking: Pick<StoredBooking, 'id' | 'reference' | 'type' | 'customerName' | 'customerId'> & { paidAmount: MoneyInput },
    previous: MoneyInput,
    method: string | null,
    { note, alreadyCounted }: PaymentAbout = {},
  ) {
    return this.ledger.recordPaymentChange(tx, actor, {
      alreadyCounted,
      source: 'booking',
      previous,
      current: booking.paidAmount,
      incomeCategory: salesCategory(booking.type),
      method: method ?? DEFAULT_METHOD,
      notes: {
        payment: () => `${say('دفعة حجز تلقائية:', 'Paiement de réservation :')} ${booking.customerName} - ${bookingTypeName(booking.type)}`,
        refund: () => `${say(
          'إرجاع المال للعميل، حجز:',
          'Remboursement de réservation :',
        )} ${booking.customerName} - ${bookingTypeName(booking.type)} (${booking.reference})`,
      },
      note,
      ref: booking.reference,
      bookingId: booking.id,
      customerId: booking.customerId,
    });
  }

  private logActivity(userId: string, agencyId: string, branchId: string | null, action: string, details: LogDetails) {
    this.activityService
      .logAction(userId, agencyId, branchId, action, details)
      .catch((error: unknown) => this.logger.warn(`Activity log failed: ${String(error)}`));
  }

  private assertPaidWithinPrice(amount: MoneyInput, paidAmount: MoneyInput) {
    if (money(paidAmount).gt(amount)) throw new BadRequestException(say(
      'المبلغ المدفوع لا يمكن أن يتجاوز سعر الحجز',
      'Le montant payé ne peut pas dépasser le prix de la réservation',
    ));
  }

  /**
   * Rights over a booking's price (phase 1, piece 3): only those who see
   * costs may set or change one, and a discount (isDiscount) needs
   * 'price.discount'. `price` is null when neither the price nor the cost changes.
   */
  private assertMayPrice(
    user: AuthUser,
    costChanged: boolean,
    price: { amount: MoneyInput; cost: MoneyInput } | null,
    before?: { amount: MoneyInput; everPaid: boolean },
  ) {
    if (costChanged) assertRight(user, 'booking.cost');
    if (price && isDiscount(price, before)) assertRight(user, 'price.discount');
  }

  private async assertRefundWithinPaid(tx: Prisma.TransactionClient, booking: StoredBooking, refund: MoneyInput) {
    if (booking.paidAmount.lt(refund)) throw new BadRequestException(REFUND_TOO_HIGH());
    await this.ledger.assertRefundable(tx, { bookingId: booking.id }, booking.paidAmount, refund);
  }

  private assertDatesInOrder(date?: Date | null, returnDate?: Date | null) {
    if (endsBeforeStart(date, returnDate)) throw new BadRequestException(say(
      'تاريخ العودة لا يمكن أن يسبق تاريخ الذهاب',
      'La date de retour ne peut pas précéder la date de départ',
    ));
  }

  /**
   * The last day to pay is a day to come, and no later than the trip unless a
   * manager accepts it (decided 2026-12-24). Returns whether one just did.
   */
  private assertPayBefore(user: AuthUser, dates: PayDates, before: PayDates | null): boolean {
    const problem = payBeforeProblem(dates, before, businessDate());
    if (problem === 'past') throw new BadRequestException(say(
      'آخر أجل للدفع لا يمكن أن يكون في الماضي',
      'La date limite de paiement ne peut pas être passée',
    ));
    if (problem === 'afterTrip' && !can(user, 'payment.extend')) throw new ForbiddenException(say(
      `آخر أجل للدفع هو تاريخ السفر (${dayFirst(dates.date ?? '—')}). يمكن لمدير منح أجل بعده.`,
      `Le paiement est attendu au plus tard le jour du voyage (${dayFirst(dates.date ?? '—')}). Un responsable peut accorder un délai plus long.`,
    ));
    return problem === 'afterTrip';
  }

  private async customerOf(customerId: string, agencyId: string) {
    const customer = await this.prisma.customer.findFirst({ where: { id: customerId, agencyId }, select: { name: true, tags: true } });
    // Same message for "missing" and "other agency": ids of other tenants cannot be probed.
    if (!customer) throw new BadRequestException(say('العميل غير موجود', 'Client introuvable'));
    return customer;
  }

  /**
   * Maps a validated DTO to Prisma data, listing every column explicitly.
   * `undefined` values are ignored by Prisma (field left unchanged).
   */
  private toData(dto: UpdateBookingDto) {
    return {
      customerId: dto.customerId,
      phone: dto.phone,
      type: dto.type,
      destination: dto.destination,
      provider: dto.provider,
      date: dateOnly(dto.date),
      returnDate: dateOnly(dto.returnDate),
      pnr: dto.pnr,
      status: dto.status,
      amount: dto.amount,
      cost: dto.cost,
      payBefore: dateOnly(dto.payBefore),
      passengers: dto.passengers,
      notes: dto.notes,
    } satisfies Prisma.GeneralBookingUncheckedUpdateInput;
  }
}
