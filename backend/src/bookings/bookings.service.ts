import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomInt } from 'crypto';
import { ActivityService } from '../activity/activity.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ReadScope, scopeWhere } from '../common/auth/scope.js';
import { findOpenShiftId } from '../shifts/till.js';
import { CreateBookingDto, UpdateBookingDto } from './dto/booking.dto.js';
import { FILE_SUMMARY, FilesService } from '../files/files.service.js';
import { MoneyInput, money } from '../common/money.js';
import { dateOnly, endsBeforeStart, today } from '../common/dates.js';

/** Attachment metadata returned with a booking; the bytes come from GET /files/:id. */
const BOOKING_FILES = { attachmentFile: { select: FILE_SUMMARY } } as const;

/** Unambiguous characters for booking references (no 0/O, 1/I/L). */
const REFERENCE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const REFERENCE_LENGTH = 8;

/**
 * Booking references look like "B-7K3QX9M2". The id is the table's primary
 * key, shared by all agencies, so it is generated here instead of by the
 * browser: the page used "B-" + 5 random digits, which collides quickly.
 * 31^8 ≈ 850 billion combinations makes a collision practically impossible.
 * TODO(roadmap step 9): per-agency sequential numbers (e.g. B-2026-0001).
 */
function newBookingReference(): string {
  let ref = 'B-';
  for (let i = 0; i < REFERENCE_LENGTH; i++) ref += REFERENCE_ALPHABET[randomInt(REFERENCE_ALPHABET.length)];
  return ref;
}

/**
 * Booking payment method (Arabic, from the booking form) → finance method.
 * The automatic payment entry used to be 'Cash' whatever the customer paid
 * with, which would make a till shift expect cash that never came in.
 */
const FINANCE_METHOD_BY_BOOKING_METHOD: Record<string, string> = {
  'نقداً': 'Cash',
  'تحويل بنكي': 'Bank Transfer',
  'بريدي موب': 'BaridiMob',
  'شيك': 'Cheque',
};
/** No method chosen on the booking: treated as cash, as before. */
const financeMethodOf = (paymentMethod: string | null) =>
  (paymentMethod && FINANCE_METHOD_BY_BOOKING_METHOD[paymentMethod]) || 'Cash';

@Injectable()
export class BookingsService {
  private readonly logger = new Logger(BookingsService.name);

  constructor(
    private prisma: PrismaService,
    private activityService: ActivityService,
    private filesService: FilesService,
  ) {}

  async create(dto: CreateBookingDto, agencyId: string, branchId: string | null, userId: string) {
    if (dto.customerId) await this.assertCustomerInAgency(dto.customerId, agencyId);
    if (branchId) await this.assertBranchInAgency(branchId, agencyId);
    this.assertConsistent(dto.amount ?? 0, dto.paidAmount ?? 0, dateOnly(dto.date), dateOnly(dto.returnDate));
    const attachment = await this.filesService.prepareLink(agencyId, 'booking_attachment', dto.attachmentFileId, null);

    // Booking and its automatic payment are written together, or not at all.
    // (Ledger rules themselves are reworked in roadmap step 9.)
    const booking = await this.prisma.$transaction(async (tx) => {
      const created = await tx.generalBooking.create({
        data: {
          ...this.toData(dto),
          id: newBookingReference(),
          customerName: dto.customerName,
          type: dto.type,
          agencyId,
          branchId,
          attachmentFileId: attachment.value,
        },
        include: BOOKING_FILES,
      });

      if (created.paidAmount.gt(0)) {
        await tx.financeTransaction.create({
          data: {
            id: `TRX-${created.id}`,
            agencyId,
            branchId,
            type: 'دخل',
            date: created.date ?? today(),
            category: 'مبيعات ' + (created.type || 'عامة'),
            amount: created.paidAmount,
            method: financeMethodOf(created.paymentMethod),
            status: 'مؤكد',
            // The payment is part of the employee's open till shift, if any.
            shiftId: await findOpenShiftId(tx, userId, agencyId, branchId),
            ref: created.id,
            notes: `دفعة حجز تلقائية: ${created.customerName} - ${created.type || ''}`,
            customerId: created.customerId ?? undefined,
          },
        });
      }
      return created;
    });

    this.activityService
      .logAction(userId, agencyId, branchId, 'حجز جديد', `تم تسجيل حجز جديد للعميل ${booking.customerName}`)
      .catch((error: unknown) => this.logger.warn(`Activity log failed: ${String(error)}`));

    return booking;
  }

  findAll(scope: ReadScope) {
    return this.prisma.generalBooking.findMany({
      where: scopeWhere(scope),
      include: BOOKING_FILES,
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: string, scope: ReadScope) {
    const booking = await this.prisma.generalBooking.findFirst({
      where: { id, ...scopeWhere(scope) },
      include: BOOKING_FILES,
    });
    if (!booking) throw new NotFoundException('الحجز غير موجود');
    return booking;
  }

  async update(id: string, dto: UpdateBookingDto, scope: ReadScope) {
    const existing = await this.findEditable(id, scope);
    if (dto.customerId) await this.assertCustomerInAgency(dto.customerId, scope.agencyId);
    this.assertConsistent(
      dto.amount ?? existing.amount,
      dto.paidAmount ?? existing.paidAmount,
      dto.date === undefined ? existing.date : dateOnly(dto.date),
      dto.returnDate === undefined ? existing.returnDate : dateOnly(dto.returnDate),
    );

    const attachment = await this.filesService.prepareLink(
      scope.agencyId, 'booking_attachment', dto.attachmentFileId, existing.attachmentFileId,
    );

    // TODO(roadmap step 9): changing paidAmount does not update the ledger yet (audit B4).
    const booking = await this.prisma.generalBooking.update({
      where: { id },
      data: { ...this.toData(dto), customerName: dto.customerName, attachmentFileId: attachment.value },
      include: BOOKING_FILES,
    });
    await this.filesService.discard([attachment.replaced]);
    return booking;
  }

  async remove(id: string, scope: ReadScope) {
    const existing = await this.findEditable(id, scope);
    const deleted = await this.prisma.generalBooking.delete({ where: { id } });
    await this.filesService.discard([existing.attachmentFileId]);
    return deleted;
  }

  // ---------------------------------------------------------------------------

  /** Loads a booking the caller may see (agency, and branch for staff) and refuses changes once its till shift is closed. */
  private async findEditable(id: string, scope: ReadScope) {
    const booking = await this.prisma.generalBooking.findFirst({
      where: { id, ...scopeWhere(scope) },
      include: { shift: { select: { status: true } } },
    });
    if (!booking) throw new NotFoundException('الحجز غير موجود');
    if (booking.shift?.status === 'CLOSED') {
      throw new ConflictException('لا يمكن تعديل أو حذف حجز تابع لوردية مغلقة');
    }
    return booking;
  }

  /** Business rules that span several fields. */
  private assertConsistent(amount: MoneyInput, paidAmount: MoneyInput, date?: Date | null, returnDate?: Date | null) {
    if (money(paidAmount).gt(amount)) {
      throw new BadRequestException('المبلغ المدفوع لا يمكن أن يتجاوز سعر الحجز');
    }
    if (endsBeforeStart(date, returnDate)) {
      throw new BadRequestException('تاريخ العودة لا يمكن أن يسبق تاريخ الذهاب');
    }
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
      paymentStatus: dto.paymentStatus,
      amount: dto.amount,
      paidAmount: dto.paidAmount,
      cost: dto.cost,
      paymentMethod: dto.paymentMethod,
      passengers: dto.passengers,
      notes: dto.notes,
    } satisfies Prisma.GeneralBookingUncheckedUpdateInput;
  }
}
