import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ActivityService } from '../activity/activity.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ReadScope, scopeWhere } from '../common/auth/scope.js';
import { findOpenShiftId } from '../shifts/till.js';
import { dateOnly } from '../common/dates.js';
import { CreateFinanceDto, UpdateFinanceDto } from './dto/finance.dto.js';

@Injectable()
export class FinanceService {
  private readonly logger = new Logger(FinanceService.name);

  constructor(
    private prisma: PrismaService,
    private activityService: ActivityService,
  ) {}

  async create(dto: CreateFinanceDto, agencyId: string, branchId: string | null, userId: string) {
    if (dto.customerId) await this.assertCustomerInAgency(dto.customerId, agencyId);
    if (branchId) await this.assertBranchInAgency(branchId, agencyId);

    // FinanceTransaction has no createdById column: passing one made every
    // manual entry fail. The author is recorded in the activity log.
    const transaction = await this.prisma.financeTransaction.create({
      data: {
        ...this.toData(dto),
        type: dto.type,
        category: dto.category,
        amount: dto.amount,
        date: dateOnly(dto.date),
        agencyId,
        branchId,
        // Recorded during the user's open till shift → counted when it closes.
        shiftId: await findOpenShiftId(this.prisma, userId, agencyId, branchId),
      },
    });

    this.activityService
      .logAction(userId, agencyId, branchId, 'إضافة مالية', `تمت إضافة حركة مالية بقيمة ${transaction.amount} دج (${transaction.type})`)
      .catch((error: unknown) => this.logger.warn(`Activity log failed: ${String(error)}`));

    return transaction;
  }

  findAll(scope: ReadScope) {
    // TODO(performance, roadmap step 14): paginate and aggregate totals on the server.
    return this.prisma.financeTransaction.findMany({
      where: scopeWhere(scope),
      orderBy: { date: 'desc' },
    });
  }

  async findOne(id: string, scope: ReadScope) {
    const transaction = await this.prisma.financeTransaction.findFirst({
      where: { id, ...scopeWhere(scope) },
    });
    if (!transaction) throw new NotFoundException('المعاملة غير موجودة');
    return transaction;
  }

  async update(id: string, dto: UpdateFinanceDto, scope: ReadScope) {
    await this.findEditable(id, scope);
    if (dto.customerId) await this.assertCustomerInAgency(dto.customerId, scope.agencyId);
    return this.prisma.financeTransaction.update({
      where: { id },
      data: { ...this.toData(dto), type: dto.type, category: dto.category, amount: dto.amount, date: dateOnly(dto.date) },
    });
  }

  async remove(id: string, scope: ReadScope) {
    await this.findEditable(id, scope);
    return this.prisma.financeTransaction.delete({ where: { id } });
  }

  // ---------------------------------------------------------------------------

  /**
   * Loads an entry the caller may see (agency, and branch for staff) and
   * refuses changes when:
   * - it was written automatically for a booking or Umrah pilgrims: it changes
   *   only through them, or the ledger and the bookings drift apart (audit B4);
   * - its till shift is closed.
   */
  private async findEditable(id: string, scope: ReadScope) {
    const transaction = await this.prisma.financeTransaction.findFirst({
      where: { id, ...scopeWhere(scope) },
      include: { shift: { select: { status: true } } },
    });
    if (!transaction) throw new NotFoundException('المعاملة غير موجودة');
    if (transaction.source !== 'manual') {
      throw new ConflictException(
        transaction.source === 'booking'
          ? 'هذه الحركة مسجلة تلقائياً من حجز: عدّل المبلغ المدفوع في الحجز نفسه'
          : 'هذه الحركة مسجلة تلقائياً من برنامج العمرة: ألغِ حجز المعتمر من البرنامج',
      );
    }
    if (transaction.shift?.status === 'CLOSED') {
      throw new ConflictException('لا يمكن تعديل أو حذف معاملة تابعة لوردية مغلقة');
    }
    return transaction;
  }

  private async assertCustomerInAgency(customerId: string, agencyId: string) {
    const customer = await this.prisma.customer.findFirst({ where: { id: customerId, agencyId }, select: { id: true } });
    // Same message for "missing" and "other agency": ids of other tenants cannot be probed.
    if (!customer) throw new BadRequestException('العميل غير موجود');
  }

  private async assertBranchInAgency(branchId: string, agencyId: string) {
    const branch = await this.prisma.branch.findFirst({ where: { id: branchId, agencyId }, select: { id: true } });
    if (!branch) throw new BadRequestException('الفرع غير موجود');
  }

  /** Optional columns, listed explicitly. `undefined` leaves a field unchanged. */
  private toData(dto: UpdateFinanceDto) {
    return {
      cost: dto.cost,
      method: dto.method,
      status: dto.status,
      ref: dto.ref,
      notes: dto.notes,
      supplierName: dto.supplierName,
      customerId: dto.customerId,
    } satisfies Prisma.FinanceTransactionUncheckedUpdateInput;
  }
}
