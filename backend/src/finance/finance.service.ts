import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ActivityService, type LogDetails } from '../activity/activity.service.js';
import { assertOpenBranch } from '../common/auth/open-branch.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ReadScope, scopeWhere } from '../common/auth/scope.js';
import { pageArgs, type Page } from '../common/pagination.js';
import { nextReference } from '../common/references.js';
import { businessDate, dateOnly, today } from '../common/dates.js';
import { findOpenShiftId, SHIFT_CLOSED } from '../shifts/till.js';
import { paymentStatusOf } from '../bookings/booking-rules.js';
import { keptAfterBounce } from '../umrah/umrah-rules.js';
import { CreateFinanceDto, ListFinanceQueryDto, SettleFinanceDto, UpdateFinanceDto, VoidFinanceDto } from './dto/finance.dto.js';
import { categoriesOf, categoryName, initialStatus, REFUND_CATEGORY } from './finance-rules.js';
import type { LedgerActor } from './ledger.service.js';
import { assertCanRefund } from './refund-limit.js';
import { assertRight } from '../common/auth/rights.js';
import type { AuthUser } from '../common/auth/auth-user.js';
import { assertUnchanged, noteEdit } from '../common/saving/record-edits.js';
import { describeChanges, textChange } from '../common/changes.js';
import { later, say } from '../common/i18n/language.js';

/** What the ledger table shows with each entry. */
const ENTRY_DETAILS = {
  customer: { select: { id: true, name: true } },
  createdBy: { select: { id: true, name: true } },
  statusChangedBy: { select: { id: true, name: true } },
  // Names the payer when a booking was made without a customer file.
  booking: { select: { customerName: true } },
  umrahBooking: { select: { packageId: true } },
} as const satisfies Prisma.FinanceTransactionInclude;

const DEFAULT_METHOD = 'Cash';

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
          branchId,
          createdById: userId,
          // Recorded during the user's open till shift → counted when it closes.
          shiftId: await findOpenShiftId(tx, userId, agencyId, branchId),
        },
        include: ENTRY_DETAILS,
      });
    });
    this.log(actor, 'إضافة مالية', () =>
      dto.type === 'income'
        ? say(`دخل ${entry.amount} د.ج (${entry.reference})`, `Recette de ${entry.amount} DA (${entry.reference})`)
        : say(`مصروف ${entry.amount} د.ج (${entry.reference})`, `Dépense de ${entry.amount} DA (${entry.reference})`),
    );
    return entry;
  }

  /** One page of the ledger, latest dates first unless another order is asked for. */
  async findPage(scope: ReadScope, query: ListFinanceQueryDto): Promise<Page<unknown>> {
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
    return { items, total, page: query.page, pageSize: query.pageSize };
  }

  async findOne(id: string, scope: ReadScope) {
    const entry = await this.prisma.financeTransaction.findFirst({ where: { id, ...scopeWhere(scope) }, include: ENTRY_DETAILS });
    if (!entry) throw new NotFoundException(say('المعاملة غير موجودة', 'Opération introuvable'));
    return entry;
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
    return entry;
  }

  /**
   * Takes a manual entry out of the totals, keeping it in the list with the
   * reason (decided 2026-12-16). Nothing is ever deleted from the ledger.
   */
  async void(id: string, dto: VoidFinanceDto, scope: ReadScope, userId: string) {
    const existing = await this.findManual(id, scope);
    // Conditional: a parallel "cleared" or "voided" wins, and this one is refused.
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.financeTransaction.updateMany({
        where: { id, status: existing.status },
        data: { status: 'voided', countedOn: null, statusChangedAt: new Date(), statusChangedById: userId, statusNote: dto.reason },
      });
      // Inside: refused, it must not count as recorded (common/saving).
      if (count === 0) throw new ConflictException(say(
        'تغيرت حالة هذه الحركة، حدّث الصفحة ثم أعد المحاولة',
        'L’état de cette opération a changé. Actualisez la page, puis réessayez',
      ));
    });
    this.log(
      { agencyId: scope.agencyId, branchId: existing.branchId, userId },
      'إلغاء حركة مالية',
      () => `${existing.reference} (${existing.amount} ${say('د.ج):', 'DA) :')} ${dto.reason}`,
    );
    return this.findOne(id, scope);
  }

  /**
   * Records what the bank did with a pending cheque or transfer. Cleared: it
   * counts from today. Bounced: it never counts, and the booking it paid owes
   * that amount again.
   */
  async settle(id: string, dto: SettleFinanceDto, scope: ReadScope, userId: string) {
    const entry = await this.findOne(id, scope);
    const cleared = dto.outcome === 'confirmed';
    await this.prisma.$transaction(async (tx) => {
      // The booking first, like every payment: money on it moves one step at a time.
      if (entry.bookingId) await tx.$queryRaw`SELECT "id" FROM "GeneralBooking" WHERE "id" = ${entry.bookingId} FOR UPDATE`;
      if (entry.umrahBookingId) await tx.$queryRaw`SELECT "id" FROM "UmrahBooking" WHERE "id" = ${entry.umrahBookingId} FOR UPDATE`;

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
      if (!cleared) await this.takeBack(tx, entry);
    });
    this.log(
      { agencyId: scope.agencyId, branchId: entry.branchId, userId },
      cleared ? 'تحصيل مبلغ' : 'مبلغ لم يُحصّل',
      () => `${entry.reference} (${entry.amount} ${say('د.ج', 'DA')})${entry.ref ? ` - ${entry.ref}` : ''}`,
    );
    return this.findOne(id, scope);
  }

  // ---------------------------------------------------------------------------

  /** A bounced payment is no longer paid on its booking. Nothing left the till, so no refund is written. */
  private async takeBack(
    tx: Prisma.TransactionClient,
    { bookingId, umrahBookingId, amount }: { bookingId: string | null; umrahBookingId: string | null; amount: Prisma.Decimal },
  ) {
    if (bookingId) {
      const booking = await tx.generalBooking.findUniqueOrThrow({ where: { id: bookingId }, select: { amount: true, paidAmount: true } });
      const paidAmount = booking.paidAmount.minus(amount);
      await tx.generalBooking.update({ where: { id: bookingId }, data: { paidAmount, paymentStatus: paymentStatusOf(booking.amount, paidAmount) } });
    }
    if (umrahBookingId) {
      const booking = await tx.umrahBooking.findUniqueOrThrow({
        where: { id: umrahBookingId },
        select: { paidAmount: true, cancellationFees: true, refundDue: true, _count: { select: { pilgrims: true } } },
      });
      await tx.umrahBooking.update({
        where: { id: umrahBookingId },
        data: {
          paidAmount: booking.paidAmount.minus(amount),
          ...keptAfterBounce(booking, amount, booking._count.pilgrims > 0),
        },
      });
    }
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
  private async findManual(id: string, scope: ReadScope, db: Pick<Prisma.TransactionClient, 'financeTransaction'> = this.prisma) {
    const entry = await db.financeTransaction.findFirst({
      where: { id, ...scopeWhere(scope) },
      include: { ...ENTRY_DETAILS, shift: { select: { status: true } } },
    });
    if (!entry) throw new NotFoundException(say('المعاملة غير موجودة', 'Opération introuvable'));
    if (entry.source !== 'manual') {
      throw new ConflictException(say(
        `هذه الحركة مسجلة تلقائياً من الحجز ${entry.ref ?? ''}: سجّل دفعة أو استرجاعاً على الحجز نفسه`,
        `Cette opération vient automatiquement de la réservation ${entry.ref ?? ''} : enregistrez un paiement ou un remboursement sur la réservation elle-même`,
      ));
    }
    if (entry.status === 'voided' || entry.status === 'bounced') throw new ConflictException(say(
      'هذه الحركة ملغاة أو مرفوضة ولا يمكن تغييرها',
      'Cette opération est annulée ou rejetée et ne peut plus changer',
    ));
    if (entry.shift?.status === SHIFT_CLOSED) {
      throw new ConflictException(say(
        'هذه الحركة تابعة لوردية مغلقة: سجّل حركة معاكسة بدل تغييرها',
        'Cette opération appartient à une caisse fermée : enregistrez une opération inverse au lieu de la modifier',
      ));
    }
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
