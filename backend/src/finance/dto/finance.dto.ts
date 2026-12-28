import { PickType, PartialType } from '@nestjs/mapped-types';
import { IsIn, IsOptional, IsString, IsUUID, Length, MaxLength } from 'class-validator';
import { Trim, TrimToUndefined } from '../../common/validation/transforms.js';
import { MSG } from '../../common/validation/rules.js';
import { stack } from '../../common/validation/stack.js';
import { PageQueryDto } from '../../common/pagination.js';
import {
  CalendarDate,
  OptionalAmount,
  OptionalId,
  OptionalRequiredChoice,
  OptionalText,
  RequiredAmount,
} from '../../common/validation/fields.js';
import {
  OVERVIEW_PERIODS,
  PAYMENT_METHODS,
  REMINDER_CHANNELS,
  TRANSACTION_CATEGORIES,
  TRANSACTION_STATUSES,
  TRANSACTION_TYPES,
  type OverviewPeriod,
  type ReminderChannel,
} from '../finance-rules.js';
import { later } from '../../common/i18n/language.js';
import { OptionalBase, type Base } from '../../common/saving/record-edits.js';
import { PROFIT_GROUPS, type ProfitGroup } from '../profit-rules.js';

/** Statuses a new entry may ask for; the others have their own requests. */
export const NEW_TRANSACTION_STATUSES = ['confirmed', 'pending'] as const;
/** What the bank decided about a pending payment. */
export const SETTLE_OUTCOMES = ['confirmed', 'bounced'] as const;
export const TRANSACTION_SORTS = ['date', 'amount'] as const;
const SORT_DIRECTIONS = ['asc', 'desc'] as const;

/**
 * A manual income or expense entry. Money for a booking is recorded on the
 * booking (POST /bookings/:id/payments), which writes its own entry. Not
 * accepted from the client: `id`, `reference`, `agencyId`, `shiftId`,
 * `createdById` and `createdAt`.
 */
export class CreateFinanceDto {
  @IsIn(TRANSACTION_TYPES, { message: later('نوع العملية يجب أن يكون مقبوضات أو مصروفات', 'Le type d’opération doit être un encaissement ou un décaissement') })
  type: (typeof TRANSACTION_TYPES)[number];

  /** Must be one of the type's own categories (checked in the service). */
  @IsIn(TRANSACTION_CATEGORIES, { message: later('التصنيف غير صالح', 'Catégorie non valide') })
  category: string;

  /** Required and strictly positive: the type says whether money comes in or goes out. */
  @RequiredAmount(later('المبلغ', 'Montant'), { positive: true })
  amount: number;

  /** Purchase cost behind an income line (used for margins). */
  @OptionalAmount(later('التكلفة', 'Coût')) cost?: number;

  @Trim()
  @CalendarDate()
  date: string;

  @OptionalRequiredChoice(PAYMENT_METHODS) method?: string;
  /** "pending" for a bank payment not received yet; cheques always start pending. */
  @OptionalRequiredChoice(NEW_TRANSACTION_STATUSES) status?: string;

  /** External reference: invoice or cheque number... */
  @OptionalText(100) ref?: string | null;
  @OptionalText(1000) notes?: string | null;
  @OptionalText(200) supplierName?: string | null;

  /** Must be a customer of the caller's agency (checked in the service). */
  @OptionalId(later('العميل غير صالح', 'Client non valide'))
  customerId?: string | null;

  /** Only honoured for agency admins; must belong to the caller's agency. */
  @OptionalId(later('الفرع غير صالح', 'Succursale non valide'))
  branchId?: string | null;
}

/**
 * Only what describes an entry can be corrected. Its amount, type, method and
 * date are what the books say happened: a wrong one is voided and entered again.
 */
export class UpdateFinanceDto extends PartialType(
  PickType(CreateFinanceDto, ['category', 'ref', 'notes', 'supplierName', 'customerId'] as const),
) {
  /** What the fields sent held when the page read them (docs/SAVING.md). */
  @OptionalBase() base?: Base;
}

/** `POST /finance/:id/settle`: a pending cheque or transfer cleared, or bounced. */
export class SettleFinanceDto {
  @IsIn(SETTLE_OUTCOMES, { message: later('نتيجة التحصيل غير صالحة', 'Résultat de l’encaissement non valide') })
  outcome: (typeof SETTLE_OUTCOMES)[number];

  @OptionalText(500) note?: string | null;
}

/** `POST /finance/:id/void`. */
export class VoidFinanceDto {
  @Trim()
  @IsString({ message: MSG.string })
  @Length(3, 500, { message: later('سبب الإلغاء مطلوب (3 أحرف على الأقل)', 'Le motif de l’annulation est obligatoire (3 caractères au minimum)') })
  reason: string;
}

/** `GET /finance/stats`. Branches as everywhere: one or "all" for admins; staff always see their own (readScope). */
export class FinanceStatsQueryDto {
  @IsOptional()
  @IsString({ message: MSG.string })
  @MaxLength(50, { message: MSG.tooLong(50) })
  branchId?: string;
}

/** An optional day in a query string: "" means no limit. */
const OptionalDay = () => stack(IsOptional(), TrimToUndefined(), CalendarDate());

/** `GET /finance`: one page of the ledger. */
export class ListFinanceQueryDto extends PageQueryDto {
  @IsOptional()
  @IsString({ message: MSG.string })
  @MaxLength(50, { message: MSG.tooLong(50) })
  branchId?: string;

  /** Matches the voucher number, external reference, notes, supplier or customer (case-insensitive). */
  @IsOptional()
  @TrimToUndefined()
  @IsString({ message: MSG.string })
  @MaxLength(100, { message: MSG.tooLong(100) })
  search?: string;

  @OptionalRequiredChoice(TRANSACTION_TYPES) type?: string;
  @OptionalRequiredChoice(TRANSACTION_STATUSES) status?: string;
  @OptionalRequiredChoice(TRANSACTION_CATEGORIES) category?: string;
  @OptionalRequiredChoice(PAYMENT_METHODS) method?: string;
  /** Voucher dates, both included. */
  @OptionalDay() from?: string;
  @OptionalDay() to?: string;
  /** The entries of one till shift. */
  @IsOptional()
  @TrimToUndefined()
  @IsString({ message: MSG.string })
  @MaxLength(50, { message: MSG.tooLong(50) })
  shiftId?: string;

  @OptionalRequiredChoice(TRANSACTION_SORTS) sort?: (typeof TRANSACTION_SORTS)[number];
  @OptionalRequiredChoice(SORT_DIRECTIONS) direction?: (typeof SORT_DIRECTIONS)[number];
}

/** `GET /finance/report`: both days included. */
export class FinanceReportQueryDto extends FinanceStatsQueryDto {
  @Trim() @CalendarDate() from: string;
  @Trim() @CalendarDate() to: string;
}

/** `GET /finance/profits`: bookings made between two days (both included), split by `groupBy`. */
export class ProfitReportQueryDto extends FinanceReportQueryDto {
  @OptionalRequiredChoice(PROFIT_GROUPS) groupBy?: ProfitGroup;
}

/** `GET /finance/overview`: the dashboard's money. */
export class FinanceOverviewQueryDto extends FinanceStatsQueryDto {
  @OptionalRequiredChoice(OVERVIEW_PERIODS) period?: OverviewPeriod;
}

/** `GET /finance/day`: today in Algeria, unless another day is asked for. */
export class FinanceDayQueryDto extends FinanceStatsQueryDto {
  @IsOptional()
  @TrimToUndefined()
  @CalendarDate()
  date?: string;
}

/** `GET /finance/debts`: everyone's, one customer's, or what is left on one booking (general or Umrah). */
export class FinanceDebtsQueryDto extends FinanceStatsQueryDto {
  @IsOptional()
  @TrimToUndefined()
  @IsUUID('all', { message: later('العميل غير صالح', 'Client non valide') })
  customerId?: string;

  @IsOptional()
  @TrimToUndefined()
  @IsUUID('all', { message: later('الحجز غير صالح', 'Réservation non valide') })
  bookingId?: string;

  /** A booking's whole number, as on the customer's receipt. */
  @IsOptional()
  @TrimToUndefined()
  @IsString({ message: MSG.string })
  @MaxLength(30, { message: MSG.tooLong(30) })
  reference?: string;
}

/** `POST /finance/reminders/:bookingId`: the customer was called, or sent a message. */
export class ReminderDto {
  @IsIn(REMINDER_CHANNELS, { message: later('طريقة التذكير غير صالحة', 'Moyen de rappel non valide') })
  channel: ReminderChannel;
}
