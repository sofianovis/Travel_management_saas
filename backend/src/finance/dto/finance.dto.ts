import { OmitType, PartialType } from '@nestjs/mapped-types';
import { Transform } from 'class-transformer';
import { IsIn, IsNumber, IsString, Length, Matches, Max, Min } from 'class-validator';
import { Trim } from '../../common/validation/transforms.js';
import { DATE_ONLY_PATTERN, MSG } from '../../common/validation/rules.js';
import {
  MAX_AMOUNT,
  OptionalAmount,
  OptionalId,
  OptionalRequiredChoice,
  OptionalText,
} from '../../common/validation/fields.js';

/**
 * Allowed values, matching the finance page form. Plain strings until the
 * data-model step turns them into enums.
 * - 'منجز' is written by Umrah refunds and kept as a valid status.
 * - Categories stay free text: bookings and Umrah generate their own
 *   ("مبيعات فندق", "إرجاع أموال", ...), and agencies may need new ones.
 */
export const TRANSACTION_TYPES = ['دخل', 'مصروف'] as const;
export const PAYMENT_METHODS = ['Cash', 'CIB', 'BaridiMob', 'Bank Transfer'] as const;
export const TRANSACTION_STATUSES = ['مؤكد', 'قيد المراجعة', 'منجز'] as const;

/**
 * A manual income or expense entry. Not accepted from the client: `id`,
 * `agencyId`, `shiftId` and `createdAt`.
 */
export class CreateFinanceDto {
  @IsIn(TRANSACTION_TYPES, { message: 'نوع العملية يجب أن يكون دخل أو مصروف' })
  type: string;

  @Trim()
  @IsString({ message: MSG.string })
  @Length(1, 100, { message: 'التصنيف مطلوب (100 حرف كحد أقصى)' })
  category: string;

  /** Required and strictly positive: the type says whether money comes in or goes out. */
  @Transform(({ value }) => (typeof value === 'string' && value.trim() !== '' ? Number(value) : value))
  @IsNumber({ allowNaN: false, allowInfinity: false }, { message: 'المبلغ مطلوب ويجب أن يكون رقماً' })
  @Min(0.01, { message: 'المبلغ يجب أن يكون أكبر من صفر' })
  @Max(MAX_AMOUNT, { message: 'المبلغ كبير جداً' })
  amount: number;

  /** Purchase cost behind an income line (used for margins). */
  @OptionalAmount('التكلفة') cost?: number;

  @Trim()
  @Matches(DATE_ONLY_PATTERN, { message: MSG.date })
  date: string;

  @OptionalRequiredChoice(PAYMENT_METHODS) method?: string;
  @OptionalRequiredChoice(TRANSACTION_STATUSES) status?: string;

  /** External reference: invoice number, booking reference, receipt number... */
  @OptionalText(100) ref?: string | null;
  @OptionalText(1000) notes?: string | null;
  @OptionalText(200) supplierName?: string | null;

  /** Must be a customer of the caller's agency (checked in the service). */
  @OptionalId('العميل غير صالح')
  customerId?: string | null;

  /** Only honoured for agency admins; must belong to the caller's agency. */
  @OptionalId('الفرع غير صالح')
  branchId?: string | null;
}

/** Every field optional; the branch of an existing entry cannot be changed. */
export class UpdateFinanceDto extends PartialType(OmitType(CreateFinanceDto, ['branchId'] as const)) {}
