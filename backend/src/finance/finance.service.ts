import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ActivityService, type LogDetails } from '../activity/activity.service.js';
import { assertOpenBranch } from '../common/auth/open-branch.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { journalScope, ReadScope, readScope, scopeWhere } from '../common/auth/scope.js';
import { pageArgs, type Page } from '../common/pagination.js';
import { nextReference } from '../common/references.js';
import { businessDate, dateOnly, today } from '../common/dates.js';
import { holdOpen, SHIFT_CLOSED, SHIFT_OPEN, tillFor } from '../shifts/till.js';
import { paymentStatusOf } from '../bookings/booking-rules.js';
import { agencyRules } from '../umrah/umrah-agency.js';
import { bookingTerms, depositFor } from '../umrah/umrah-terms.js';
import { bookingTotals, keptAfterBounce, keptAfterVoid, less, smaller } from '../umrah/umrah-rules.js';
import { CreateFinanceDto, ListFinanceQueryDto, SettleFinanceDto, UpdateFinanceDto, VoidFinanceDto } from './dto/finance.dto.js';
import { categoriesOf, categoryName, initialStatus, REFUND_CATEGORY } from './finance-rules.js';
import type { LedgerActor } from './ledger.service.js';
import { assertCanRefund } from './refund-limit.js';
import { voidProblem, type VoidProblem } from './void-rules.js';
import { assertRight, missingRight, type Right } from '../common/auth/rights.js';
import type { AuthUser } from '../common/auth/auth-user.js';
import { assertUnchanged, noteEdit } from '../common/saving/record-edits.js';
import { describeChanges, textChange } from '../common/changes.js';
import { later, say } from '../common/i18n/language.js';
import { ZERO } from '../common/money.js';

/** What the ledger table shows with each entry. */
const ENTRY_DETAILS = {
  customer: { select: { id: true, name: true } },
  createdBy: { select: { id: true, name: true } },
  statusChangedBy: { select: { id: true, name: true } },
  /** Where the money was received, and the branch of the booking it pays: they may differ. */
  branch: { select: { id: true, name: true } },
  // Names the payer when a booking was made without a customer file.
  booking: { select: { customerName: true, branch: { select: { id: true, name: true } } } },
  umrahBooking: { select: { packageId: true, branch: { select: { id: true, name: true } } } },
  shift: { select: { status: true } },
} as const satisfies Prisma.FinanceTransactionInclude;
type DetailedEntry = Prisma.FinanceTransactionGetPayload<{ include: typeof ENTRY_DETAILS }>;

/** Who reads the entries. */
type Reader = { userId: string; rights: readonly Right[] };

/** An entry as the API returns it. `mayVoid`: this person may cancel it now (void-rules.ts). */
const entryView = ({ shift, ...entry }: DetailedEntry, reader: Reader, branch: string | undefined) => ({
  ...entry,
  mayVoid: voidProblem({ ...entry, shift }, { ...reader, branch }) === null,
});

const DEFAULT_METHOD = 'Cash';
const FINAL = later('هذه الحركة ملغاة أو مرفوضة ولا يمكن تغييرها', 'Cette opération est annulée ou rejetée et ne peut plus changer');
const CLOSED_TILL = later(
  'هذه الحركة تابعة لوردية مغلقة: سجّل حركة معاكسة بدل تغييرها',
  'Cette opération appartient à une caisse fermée : enregistrez une opération inverse au lieu de la modifier',
);

/** Manual entries, and what the bank says about pending ones. Automatic entries come from LedgerService. */
@Injectable()
export class FinanceService {
  private readonly logger = new Logger(FinanceService.name);

  constructor(
    private prisma: PrismaService,
    private activityService: ActivityService,
  ) {}

  /**
   * A manual entry. An expense needs the 'expense.record' right; money given
   * back to a customer ("refunds") also needs 'money.refund' and counts in
   * the person's daily refund limit. A purchase cost needs 'booking.cost'.
   */
  async create(dto: CreateFinanceDto, actor: LedgerActor) {
    const { agencyId, branchId, userId } = actor;
    if (dto.type === 'expense') assertRight(actor, 'expense.record');
    // The purchase cost behind an income line is hidden from those who may not see costs.
    if (dto.cost) assertRight(actor, 'booking.cost');
    if (dto.customerId) await this.assertCustomerInAgency(dto.customerId, agencyId);
    if (branchId) await assertOpenBranch(this.prisma, branchId, agencyId);
    this.assertCategoryFits(dto.type, dto.category);
    if (dto.date > businessDate()) throw new BadRequestException(say(
      'لا يمكن تسجيل حركة بتاريخ لم يأتِ بعد',
      'Une opération ne peut pas porter une date future',
    ));

    const method = dto.method ?? DEFAULT_METHOD;
    const status = initialStatus(dto.type, method, dto.status);
    const date = dateOnly(dto.date);
    const entry = await this.prisma.$transaction(async (tx) => {
      const place = await tillFor(tx, actor, method);
      if (dto.type === 'expense' && dto.category === REFUND_CATEGORY) await assertCanRefund(tx, actor, dto.amount);
      return tx.financeTransaction.create({
        data: {
          reference: await nextReference(tx, 'F', agencyId),
          type: dto.type,
          category: dto.category,
          amount: dto.amount,
          cost: dto.cost,
          method,
          status,
          date,
          countedOn: status === 'confirmed' ? date : null,
          ref: dto.ref,
          notes: dto.notes,
          supplierName: dto.supplierName,
          customerId: dto.customerId,
          agencyId,
          createdById: userId,
          // Recorded during the user's open till shift → counted when it closes.
          ...place,
        },
        include: ENTRY_DETAILS,
      });
    });
    this.log(actor, 'إضافة مالية', () =>
      dto.type === 'income'
        ? say(`مقبوضات: ${entry.amount} د.ج (${entry.reference})`, `Encaissement de ${entry.amount} DA (${entry.reference})`)
        : say(`مصروفات: ${entry.amount} د.ج (${entry.reference})`, `Décaissement de ${entry.amount} DA (${entry.reference})`),
    );
    return entryView(entry, actor, actor.anyBranch ? undefined : (branchId ?? undefined));
  }

  /** One page of the ledger, latest dates first unless another order is asked for. */
  async findPage(scope: ReadScope, query: ListFinanceQueryDto, reader: Reader): Promise<Page<unknown>> {
    const where = this.listWhere(scope, query);
    const direction = query.direction ?? 'desc';
    const [items, total] = await this.prisma.$transaction([
      this.prisma.financeTransaction.findMany({
        where,
        include: ENTRY_DETAILS,
        // Entries of one day follow the order they were recorded in; id breaks ties.
        orderBy: [{ [query.sort ?? 'date']: direction }, { createdAt: direction }, { id: 'asc' }],
        ...pageArgs(query),
      }),
      this.prisma.financeTransaction.count({ where }),
    ]);
    return { items: items.map((entry) => entryView(entry, reader, scope.branchId)), total, page: query.page, pageSize: query.pageSize };
  }

  async findOne(id: string, scope: ReadScope, reader: Reader) {
    return entryView(await this.load(this.prisma, id, scope), reader, scope.branchId);
  }

  /**
   * One booking's balance, with its payments and refunds, latest first. Any
   * branch may receive money for a booking, so its balance is for all staff;
   * the lines of another branch's booking only for those who may read them.
   */
  async paymentsOf(bookingId: string, user: AuthUser) {
    const { agencyId, branchId } = readScope(user);
    const { shared, ...balance } = await this.balanceOf(bookingId, agencyId, branchId);
    const entries = await this.prisma.financeTransaction.findMany({
      where: { ...(shared ? { agencyId } : scopeWhere(journalScope(user))), OR: [{ bookingId }, { umrahBookingId: bookingId }] },
      include: ENTRY_DETAILS,
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
    });
    return { ...balance, entries: entries.map((entry) => entryView(entry, user, branchId)) };
  }

  /**
   * Everything a customer paid or was given back, latest first, with what a
   * receipt needs. The same rule as paymentsOf: the lines of another branch
   * only for those who may read them; `hidden` says how many are left out.
   */
  async paymentsOfCustomer(customerId: string, user: AuthUser) {
    const { agencyId, branchId } = readScope(user);
    const known = await this.prisma.customer.count({ where: { id: customerId, agencyId } });
    if (known === 0) throw new NotFoundException(say('العميل غير موجود', 'Client introuvable'));
    // A booking moved to another customer takes its payments along, though their lines keep the first name.
    const theirs: Prisma.FinanceTransactionWhereInput = {
      agencyId,
      OR: [{ customerId, bookingId: null, umrahBookingId: null }, { booking: { customerId } }, { umrahBooking: { customerId } }],
    };
    const readable: Prisma.FinanceTransactionWhereInput[] = [scopeWhere(journalScope(user)), { umrahBookingId: { not: null } }];
    if (branchId) readable.push({ booking: { branchId } });
    const [count, entries] = await Promise.all([
      this.prisma.financeTransaction.count({ where: theirs }),
      this.prisma.financeTransaction.findMany({
        where: { AND: [theirs, { OR: readable }] },
        include: ENTRY_DETAILS,
        orderBy: [{ date: 'desc' }, { createdAt: 'desc' }, { id: 'asc' }],
      }),
    ]);
    return { entries: entries.map((entry) => entryView(entry, user, branchId)), hidden: count - entries.length };
  }

  /** `shared`: a booking of the reader's own branch, or an Umrah one, which all branches share. */
  private async balanceOf(id: string, agencyId: string, branchId: string | undefined) {
    const read = { ledgerEntries: { where: { status: 'pending' }, select: { amount: true } }, _count: { select: { ledgerEntries: true } } } as const;
    const [general, umrah] = await Promise.all([
      this.prisma.generalBooking.findFirst({ where: { id, agencyId }, include: read }),
      this.prisma.umrahBooking.findFirst({ where: { id, agencyId }, include: { ...read, pilgrims: { select: { price: true } } } }),
    ]);
    const booking = general ?? umrah;
    if (!booking) throw new NotFoundException(say('الحجز غير موجود', 'Réservation introuvable'));
    const totals = umrah
      ? bookingTotals(umrah)
      // Once cancelled, what is still paid was kept as a fee: nothing is owed.
      : { total: general!.amount, remaining: general!.status === 'cancelled' ? ZERO : general!.amount.minus(general!.paidAmount) };
    return {
      total: totals.total,
      remaining: totals.remaining,
      paidAmount: booking.paidAmount,
      refundDue: booking.refundDue,
      pendingAmount: booking.ledgerEntries.reduce((sum, entry) => sum.plus(entry.amount), ZERO),
      everPaid: booking._count.ledgerEntries > 0,
      status: general?.status ?? null,
      shared: !general || branchId === undefined || general.branchId === branchId,
    };
  }

  /**
   * Corrects what describes a manual entry; its money never changes (see
   * UpdateFinanceDto). The activity log keeps the old description.
   */
  async update(id: string, dto: UpdateFinanceDto, scope: ReadScope, user: AuthUser) {
    const { userId } = user;
    if (dto.customerId) await this.assertCustomerInAgency(dto.customerId, scope.agencyId);
    const { existing, entry } = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "FinanceTransaction" WHERE "id" = ${id} AND "agencyId" = ${scope.agencyId} FOR UPDATE`;
      const stored = await this.findManual(id, scope, tx);
      // An expense is described by those who may record one; calling it a refund needs that right too.
      if (stored.type === 'expense') assertRight(user, 'expense.record');
      if (dto.category === REFUND_CATEGORY && stored.category !== REFUND_CATEGORY) assertRight(user, 'money.refund');
      if (dto.category) this.assertCategoryFits(stored.type, dto.category);
      const { shift: _shift, ...shown } = stored;
      await assertUnchanged(tx, user, id, dto, shown);
      const updated = await tx.financeTransaction.update({
        where: { id },
        data: {
          category: dto.category,
          ref: dto.ref,
          notes: dto.notes,
          supplierName: dto.supplierName,
          customerId: dto.customerId,
        },
        include: ENTRY_DETAILS,
      });
      await noteEdit(tx, user, id, dto, stored, updated);
      return { existing: stored, entry: updated };
    });
    const changes = describeChanges(entry.reference, [
      textChange(later('التصنيف', 'catégorie'), () => categoryName(existing.category), () => categoryName(entry.category)),
      textChange(later('المرجع', 'référence'), existing.ref, entry.ref),
      textChange(later('الملاحظات', 'notes'), existing.notes, entry.notes),
      textChange(later('المورد', 'fournisseur'), existing.supplierName, entry.supplierName),
      textChange(later('العميل', 'client'), existing.customer?.name ?? null, entry.customer?.name ?? null),
    ]);
    if (changes) this.log({ agencyId: scope.agencyId, branchId: entry.branchId, userId }, 'تعديل حركة مالية', changes);
    return entryView(entry, user, scope.branchId);
  }

  /**
   * Takes an entry out of the totals, keeping it in the list with the reason
   * (decided 2026-12-16). Nothing is ever deleted from the ledger. A
   * customer's payment is then owed again on its booking (decided
   * 2026-12-27). Who may cancel what: void-rules.ts.
   */
  async void(id: string, dto: VoidFinanceDto, user: AuthUser) {
    const { userId } = user;
    const scope = readScope(user);
    const { existing, short } = await this.prisma.$transaction(async (tx) => {
      const found = await this.load(tx, id, scope);
      await this.lockBookingOf(tx, found);
      // Held open until the end: a till being closed counts this entry, or this waits and finds it closed.
      const open = found.shiftId !== null && (await holdOpen(tx, found.shiftId));
      const shift = found.shift && { status: open ? SHIFT_OPEN : SHIFT_CLOSED };
      const problem = voidProblem({ ...found, shift }, { ...user, branch: scope.branchId });
      if (problem) throw this.refusedVoid(problem);
      if (found.source !== 'manual') await this.assertNotGivenBack(tx, found);
      // Conditional: a parallel "cleared" or "voided" wins, and this one is refused.
      const { count } = await tx.financeTransaction.updateMany({
        where: { id, status: found.status },
        data: { status: 'voided', countedOn: null, statusChangedAt: new Date(), statusChangedById: userId, statusNote: dto.reason },
      });
      // Inside: refused, it must not count as recorded (common/saving).
      if (count === 0) throw new ConflictException(say(
        'تغيرت حالة هذه الحركة، حدّث الصفحة ثم أعد المحاولة',
        'L’état de cette opération a changé. Actualisez la page, puis réessayez',
      ));
      return { existing: found, ...(await this.takeBack(tx, found, 'voided')) };
    });
    this.log(
      { agencyId: scope.agencyId, branchId: existing.branchId, userId },
      'إلغاء حركة مالية',
      () => [
        `${[existing.reference, existing.source !== 'manual' && existing.ref].filter(Boolean).join(' - ')} (${existing.amount} ${say('د.ج):', 'DA) :')} ${dto.reason}`,
        short && say(`العربون غير كامل: ${short.paid} د.ج من ${short.deposit}`, `Acompte incomplet : ${short.paid} DA sur ${short.deposit}`),
      ].filter(Boolean).join('. '),
    );
    return this.findOne(id, scope, user);
  }

  /**
   * Records what the bank did with a pending cheque or transfer. Cleared: it
   * counts from today. Bounced: it never counts, and the booking it paid owes
   * that amount again.
   */
  async settle(id: string, dto: SettleFinanceDto, scope: ReadScope, user: AuthUser) {
    const { userId } = user;
    const entry = await this.load(this.prisma, id, scope);
    const cleared = dto.outcome === 'confirmed';
    await this.prisma.$transaction(async (tx) => {
      await this.lockBookingOf(tx, entry);
      const { count } = await tx.financeTransaction.updateMany({
        where: { id, status: 'pending' },
        data: {
          status: dto.outcome,
          countedOn: cleared ? today() : null,
          statusChangedAt: new Date(),
          statusChangedById: userId,
          statusNote: dto.note,
        },
      });
      if (count === 0) throw new ConflictException(say('هذه الحركة ليست في انتظار التحصيل', 'Cette opération n’est pas en attente d’encaissement'));
      if (!cleared) await this.takeBack(tx, entry, 'bounced');
    });
    this.log(
      { agencyId: scope.agencyId, branchId: entry.branchId, userId },
      cleared ? 'تحصيل مبلغ' : 'مبلغ لم يُحصّل',
      () => `${entry.reference} (${entry.amount} ${say('د.ج', 'DA')})${entry.ref ? ` - ${entry.ref}` : ''}`,
    );
    return this.findOne(id, scope, user);
  }

  // ---------------------------------------------------------------------------

  private async load(db: Pick<Prisma.TransactionClient, 'financeTransaction'>, id: string, scope: ReadScope): Promise<DetailedEntry> {
    const entry = await db.financeTransaction.findFirst({ where: { id, ...scopeWhere(scope) }, include: ENTRY_DETAILS });
    if (!entry) throw new NotFoundException(say('المعاملة غير موجودة', 'Opération introuvable'));
    return entry;
  }

  /** The booking first, like every payment: money on it moves one step at a time. */
  private async lockBookingOf(tx: Prisma.TransactionClient, { bookingId, umrahBookingId }: Pick<DetailedEntry, 'bookingId' | 'umrahBookingId'>) {
    if (bookingId) await tx.$queryRaw`SELECT "id" FROM "GeneralBooking" WHERE "id" = ${bookingId} FOR UPDATE`;
    if (umrahBookingId) await tx.$queryRaw`SELECT "id" FROM "UmrahBooking" WHERE "id" = ${umrahBookingId} FOR UPDATE`;
  }

  private refusedVoid(problem: VoidProblem) {
    if (problem === 'entry.void') return missingRight('entry.void');
    if (problem === 'payment.cancel') return new ForbiddenException(say(
      'يمكنك إلغاء دفعة سجلتها أنت ما دامت ورديتك مفتوحة. بعد ذلك يلغيها مدير.',
      'Vous pouvez annuler un paiement que vous avez saisi tant que votre caisse est ouverte. Ensuite, c’est à un responsable de le faire.',
    ));
    if (problem === 'refund') return new ConflictException(say(
      'لا يُلغى إرجاع المال للعميل: إن لم يأخذ العميل المبلغ فسجّله دفعة جديدة على الحجز، بعد إعادة فتحه إن كان ملغى',
      'Un remboursement ne s’annule pas : si le client n’a pas pris l’argent, enregistrez-le comme un nouveau paiement sur la réservation, après l’avoir rouverte si elle est annulée',
    ));
    return new ConflictException(problem === 'final' ? FINAL() : CLOSED_TILL());
  }

  /** What was given back since, and cheques not cleared yet, must stay covered by the other payments. */
  private async assertNotGivenBack(tx: Prisma.TransactionClient, entry: DetailedEntry) {
    const { bookingId, umrahBookingId, amount } = entry;
    const read = { select: { paidAmount: true } } as const;
    const booking = bookingId
      ? await tx.generalBooking.findUniqueOrThrow({ where: { id: bookingId }, ...read })
      : umrahBookingId && (await tx.umrahBooking.findUniqueOrThrow({ where: { id: umrahBookingId }, ...read }));
    if (!booking) return;
    const { _sum } = await tx.financeTransaction.aggregate({
      where: { bookingId, umrahBookingId, status: 'pending', id: { not: entry.id } },
      _sum: { amount: true },
    });
    if (booking.paidAmount.minus(amount).lt(_sum.amount ?? ZERO)) throw new ConflictException(say(
      'أُرجع جزء من هذه الدفعة للعميل بعد تسجيلها، فلا يمكن إلغاؤها',
      'Une partie de ce paiement a été rendue au client depuis : il ne peut plus être annulé',
    ));
  }

  /**
   * A payment that bounced or was cancelled is no longer paid on its booking.
   * No money moved, so no refund is written. Money that never came is not owed
   * back; one recorded by mistake changes nothing to what was promised.
   * `short`: the deposit of an Umrah booking is no longer covered.
   */
  private async takeBack(
    tx: Prisma.TransactionClient,
    { bookingId, umrahBookingId, amount, agencyId }: Pick<DetailedEntry, 'bookingId' | 'umrahBookingId' | 'amount' | 'agencyId'>,
    outcome: 'voided' | 'bounced',
  ): Promise<{ short?: { paid: Prisma.Decimal; deposit: Prisma.Decimal } }> {
    const voided = outcome === 'voided';
    if (bookingId) {
      const booking = await tx.generalBooking.findUniqueOrThrow({ where: { id: bookingId }, select: { amount: true, paidAmount: true, refundDue: true } });
      const paidAmount = booking.paidAmount.minus(amount);
      await tx.generalBooking.update({
        where: { id: bookingId },
        data: {
          paidAmount,
          paymentStatus: paymentStatusOf(booking.amount, paidAmount),
          refundDue: voided ? smaller(booking.refundDue, paidAmount) : less(booking.refundDue, amount),
        },
      });
    }
    if (umrahBookingId) {
      const booking = await tx.umrahBooking.findUniqueOrThrow({
        where: { id: umrahBookingId },
        select: {
          paidAmount: true, cancellationFees: true, refundDue: true, terms: true,
          package: { select: { terms: true } },
          pilgrims: { select: { price: true } },
        },
      });
      const rules = await agencyRules(tx, agencyId);
      const terms = bookingTerms(booking.terms, booking.package.terms, rules);
      // After a bounced cheque, some agencies claim a fee even when everyone withdrew.
      const feeOwed = booking.pilgrims.length > 0 || (terms ?? rules).claim === 'always';
      const paidAmount = booking.paidAmount.minus(amount);
      const stayingPrice = booking.pilgrims.reduce((sum, p) => sum.plus(p.price), ZERO);
      await tx.umrahBooking.update({
        where: { id: umrahBookingId },
        data: voided ? keptAfterVoid(booking, amount, stayingPrice) : { paidAmount, ...keptAfterBounce(booking, amount, feeOwed) },
      });
      const deposit = depositFor(terms, booking.pilgrims.map((p) => p.price));
      if (voided && deposit.gt(paidAmount)) return { short: { paid: paidAmount, deposit } };
    }
    return {};
  }

  private listWhere(scope: ReadScope, query: ListFinanceQueryDto): Prisma.FinanceTransactionWhereInput {
    const where: Prisma.FinanceTransactionWhereInput = {
      ...scopeWhere(scope),
      type: query.type,
      status: query.status,
      category: query.category,
      method: query.method,
      shiftId: query.shiftId,
    };
    if (query.from || query.to) where.date = { gte: dateOnly(query.from), lte: dateOnly(query.to) };
    if (query.search) {
      const contains = { contains: query.search, mode: 'insensitive' as const };
      // `id` too: vouchers printed before step 14 carry it.
      where.OR = [
        ...(['reference', 'ref', 'notes', 'notesFr', 'supplierName', 'id'] as const).map((field) => ({ [field]: contains })),
        { customer: { name: contains } },
      ];
    }
    return where;
  }

  /**
   * Loads an entry the caller may see (agency, and branch for staff) and
   * refuses changes when:
   * - it was written by a booking: it changes only through it, or the ledger
   *   and the bookings drift apart (audit B4);
   * - it is already voided or bounced;
   * - its till shift is closed.
   */
  private async findManual(id: string, scope: ReadScope, db: Pick<Prisma.TransactionClient, 'financeTransaction'>) {
    const entry = await this.load(db, id, scope);
    if (entry.source !== 'manual') {
      throw new ConflictException(say(
        `هذه الحركة مسجلة تلقائياً من الحجز ${entry.ref ?? ''}: سجّل دفعة أو إرجاع المال على الحجز نفسه`,
        `Cette opération vient automatiquement de la réservation ${entry.ref ?? ''} : enregistrez un paiement ou un remboursement sur la réservation elle-même`,
      ));
    }
    if (entry.status === 'voided' || entry.status === 'bounced') throw new ConflictException(FINAL());
    if (entry.shift?.status === SHIFT_CLOSED) throw new ConflictException(CLOSED_TILL());
    return entry;
  }

  private assertCategoryFits(type: string, category: string) {
    if (!categoriesOf(type).includes(category)) throw new BadRequestException(say(
      'التصنيف لا يناسب نوع العملية',
      'La catégorie ne correspond pas au type d’opération',
    ));
  }

  private async assertCustomerInAgency(customerId: string, agencyId: string) {
    const customer = await this.prisma.customer.findFirst({ where: { id: customerId, agencyId }, select: { id: true } });
    // Same message for "missing" and "other agency": ids of other tenants cannot be probed.
    if (!customer) throw new BadRequestException(say('العميل غير موجود', 'Client introuvable'));
  }

  private log(actor: { userId: string; agencyId: string; branchId: string | null }, action: string, details: LogDetails) {
    this.activityService
      .logAction(actor.userId, actor.agencyId, actor.branchId, action, details)
      .catch((error: unknown) => this.logger.warn(`Activity log failed: ${String(error)}`));
  }
}
