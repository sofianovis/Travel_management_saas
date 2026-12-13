import { OmitType, PartialType } from '@nestjs/mapped-types';
import { IsIn, IsString, Length } from 'class-validator';
import { Trim } from '../../common/validation/transforms.js';
import { MSG } from '../../common/validation/rules.js';
import {
  OptionalAmount,
  OptionalChoice,
  OptionalDate,
  OptionalId,
  OptionalPhone,
  OptionalRequiredChoice,
  OptionalText,
} from '../../common/validation/fields.js';

/**
 * Allowed values, matching the bookings page and booking modal.
 * Stored as text and guarded by a database CHECK that must list exactly
 * these values (prisma/MIGRATIONS.md; db-guards.spec.ts). English keys with
 * Arabic labels come with the page rewrites (roadmap steps 12-14).
 * 'قيد المعالجة' is the schema default, kept so legacy rows stay editable.
 */
export const BOOKING_TYPES = ['طيران', 'فندق', 'فيزا', 'نقل'] as const;
export const BOOKING_STATUSES = ['مؤكد', 'قيد الانتظار', 'ملغى', 'قيد المعالجة'] as const;
export const PAYMENT_STATUSES = ['غير مدفوع', 'مدفوع جزئياً', 'مدفوع بالكامل'] as const;
export const PAYMENT_METHODS = ['نقداً', 'تحويل بنكي', 'بريدي موب', 'شيك'] as const;

/**
 * Booking fields a user may set. Not accepted from the client: `id` (the
 * server generates the booking reference), `agencyId`, `shiftId`,
 * `createdAt` and relations.
 */
export class CreateBookingDto {
  /** Must be a customer of the caller's agency (checked in the service). */
  @OptionalId('العميل غير صالح')
  customerId?: string | null;

  /** Free-text name, used when the booking is not linked to a customer record. */
  @Trim()
  @IsString({ message: MSG.string })
  @Length(1, 200, { message: 'اسم العميل مطلوب' })
  customerName: string;

  @OptionalPhone() phone?: string | null;

  /** Required: the column has no default. */
  @IsIn(BOOKING_TYPES, { message: 'نوع الحجز غير صالح' })
  type: string;

  @OptionalText(200) destination?: string | null;
  /** Airline, hotel, embassy or transport company. */
  @OptionalText(200) provider?: string | null;
  @OptionalDate() date?: string | null;
  @OptionalDate() returnDate?: string | null;
  /** Airline booking reference. */
  @OptionalText(50) pnr?: string | null;

  @OptionalRequiredChoice(BOOKING_STATUSES) status?: string;
  @OptionalRequiredChoice(PAYMENT_STATUSES) paymentStatus?: string;
  @OptionalAmount('السعر') amount?: number;
  @OptionalAmount('المبلغ المدفوع') paidAmount?: number;
  @OptionalAmount('التكلفة') cost?: number;
  @OptionalChoice(PAYMENT_METHODS) paymentMethod?: string | null;

  @OptionalText(2000) passengers?: string | null;
  /** Uploaded first via POST /files (purpose booking_attachment); "" or null removes it. */
  @OptionalId('المرفق غير صالح') attachmentFileId?: string | null;
  @OptionalText(5000) notes?: string | null;

  /**
   * Target branch. Only honoured for agency admins (others always book in
   * their own branch); must belong to the caller's agency.
   */
  @OptionalId('الفرع غير صالح')
  branchId?: string | null;
}

/**
 * Every field optional. The branch of an existing booking cannot be changed
 * here: the page sends the whole booking back (including its branchId) on
 * status changes, and moving bookings between branches is not a feature.
 */
export class UpdateBookingDto extends PartialType(OmitType(CreateBookingDto, ['branchId'] as const)) {}
