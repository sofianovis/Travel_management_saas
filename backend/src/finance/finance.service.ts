import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ActivityService } from '../activity/activity.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { findOpenShiftId } from '../shifts/till.js';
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
        date: dto.date,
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

  findAll(agencyId: string, branchId?: string) {
    // TODO(performance, roadmap step 14): paginate and aggregate totals on the server.
    return this.prisma.financeTransaction.findMany({
      where: { agencyId, ...(branchId ? { branchId } : {}) },
      orderBy: { date: 'desc' },
    });
  }

  async findOne(id: string, agencyId: string, branchId?: string) {
    const transaction = await this.prisma.financeTransaction.findFirst({
      where: { id, agencyId, ...(branchId ? { branchId } : {}) },
    });
    if (!transaction) throw new NotFoundException('المعاملة غير موجودة');
    return transaction;
  }

  async update(id: string, dto: UpdateFinanceDto, agencyId: string) {
    await this.findEditable(id, agencyId);
    if (dto.customerId) await this.assertCustomerInAgency(dto.customerId, agencyId);
    return this.prisma.financeTransaction.update({
      where: { id },
      data: { ...this.toData(dto), type: dto.type, category: dto.category, amount: dto.amount, date: dto.date },
    });
  }

  async remove(id: string, agencyId: string) {
    await this.findEditable(id, agencyId);
    return this.prisma.financeTransaction.delete({ where: { id } });
  }

  // ---------------------------------------------------------------------------

  /** Loads an entry of this agency and refuses changes once its till shift is closed. */
  private async findEditable(id: string, agencyId: string) {
    const transaction = await this.prisma.financeTransaction.findFirst({
      where: { id, agencyId },
      include: { shift: { select: { status: true } } },
    });
    if (!transaction) throw new NotFoundException('المعاملة غير موجودة');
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
