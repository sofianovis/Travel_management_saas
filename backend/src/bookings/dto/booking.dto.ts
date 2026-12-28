import { OmitType, PartialType } from '@nestjs/mapped-types';
import { IsIn, IsOptional, IsString, Length, MaxLength } from 'class-validator';
import { Trim, TrimToUndefined } from '../../common/validation/transforms.js';
import { PageQueryDto } from '../../common/pagination.js';
import { MSG } from '../../common/validation/rules.js';
import {
  OptionalAmount,
  OptionalChoice,
  OptionalDate,
  OptionalFlag,
  OptionalId,
  OptionalPhone,
  OptionalRequiredChoice,
  OptionalText,
  RequiredAmount,
} from '../../common/validation/fields.js';
import { PAYMENT_METHODS } from '../../finance/finance-rules.js';
import { later } from '../../common/i18n/language.js';
import { OptionalBase, type Base } from '../../common/saving/record-edits.js';

/**
 * Allowed values. Stored as English keys (the page shows Arabic labels) and
 * guarded by a database CHECK that must list exactly these values
 * (prisma/MIGRATIONS.md; db-guards.spec.ts). Payment methods are the finance
 * ledger's own list, so a booking payment needs no translation.
 */
export const BOOKING_TYPES = ['flight', 'hotel', 'visa', 'transport'] as const;
export const BOOKING_STATUSES = ['confirmed', 'pending', 'cancelled'] as const;
/** Statuses a form may set. Cancelling has its own request, because it settles the money. */
export const OPEN_BOOKING_STATUSES = ['confirmed', 'pending'] as const;
/** Worked out by the API from the price and the amount paid; never accepted from the client. */
export const PAYMENT_STATUSES = ['unpaid', 'partial', 'paid'] as const;

/** Filters, sorting and request options (not stored). */
export const PERIODS = ['today', 'week', 'month'] as const;
export const DATE_FIELDS = ['travel', 'booked'] as const;
export const BOOKING_SORTS = ['createdAt', 'date', 'customerName', 'amount'] as const;
export const SORT_DIRECTIONS = ['asc', 'desc'] as const;
export const MONEY_DIRECTIONS = ['payment', 'refund'] as const;

/**
 * Booking fields a user may set. Not accepted from the client: `id` and
 * `reference` (the server numbers bookings), `paymentStatus`, `agencyId`,
 * `createdById`, `shiftId`, `createdAt` and relations.
 */
export class CreateBookingDto {
  /** Must be a customer of the caller's agency (checked in the service). */
  @OptionalId(later('العميل غير صالح', 'Client non valide'))
  customerId?: string | null;

  /** Free-text name, used when the booking is not linked to a customer record. */
  @Trim()
  @IsString({ message: MSG.string })
  @Length(1, 200, { message: later('اسم العميل مطلوب', 'Le nom du client est obligatoire') })
  customerName: string;

  @OptionalPhone() phone?: string | null;

  /** Required: the column has no default. */
  @IsIn(BOOKING_TYPES, { message: later('نوع الحجز غير صالح', 'Type de réservation non valide') })
  type: string;

  @OptionalText(200) destination?: string | null;
  /** Airline, hotel, embassy or transport company. */
  @OptionalText(200) provider?: string | null;
  @OptionalDate() date?: string | null;
  @OptionalDate() returnDate?: string | null;
  /** Airline booking reference. */
  @OptionalText(50) pnr?: string | null;

  @OptionalRequiredChoice(OPEN_BOOKING_STATUSES) status?: string;
  @OptionalAmount(later('السعر', 'Prix')) amount?: number;
  @OptionalAmount(later('التكلفة', 'Coût')) cost?: number;
  /** Received when the booking is made; later payments go to POST /bookings/:id/payments. */
  @OptionalAmount(later('المبلغ المدفوع', 'Montant payé')) paidAmount?: number;
  @OptionalChoice(PAYMENT_METHODS) paymentMethod?: string | null;

  /** Last day to pay what is left; empty: the travel date. Later than the trip needs 'payment.extend'. */
  @OptionalDate() payBefore?: string | null;

  /** The customer is on the blacklist and a manager goes on ('banned.accept'). */
  @OptionalFlag() acceptBanned?: boolean;

  @OptionalText(2000) passengers?: string | null;
  /** Uploaded first via POST /files (purpose booking_attachment); "" or null removes it. */
  @OptionalId(later('المرفق غير صالح', 'Pièce jointe non valide')) attachmentFileId?: string | null;
  @OptionalText(5000) notes?: string | null;

  /**
   * Target branch. Only honoured for agency admins (others always book in
   * their own branch); must belong to the caller's agency.
   */
  @OptionalId(later('الفرع غير صالح', 'Succursale non valide'))
  branchId?: string | null;
}

/**
 * Every field optional. Money already received is not edited here: it moves
 * through payments, refunds and cancelling, so each movement says how much
 * changed hands and how. The branch of a booking cannot be changed.
 */
export class UpdateBookingDto extends PartialType(
  OmitType(CreateBookingDto, ['branchId', 'paidAmount', 'paymentMethod'] as const),
) {
  /** What the fields sent held when the page read them (docs/SAVING.md). */
  @OptionalBase() base?: Base;
}

/** `POST /bookings/:id/payments`: money received from, or given back to, the customer now. */
export class BookingPaymentDto {
  @IsIn(MONEY_DIRECTIONS, { message: later('نوع العملية غير صالح', 'Type d’opération non valide') })
  direction: (typeof MONEY_DIRECTIONS)[number];

  /** The amount of this movement, not the new total. */
  @RequiredAmount(later('المبلغ', 'Montant'), { positive: true })
  amount: number;

  @IsIn(PAYMENT_METHODS, { message: later('طريقة الدفع غير صالحة', 'Mode de paiement non valide') })
  method: string;

  /** Cheque or transfer number, or anything worth reading next to the entry. */
  @OptionalText(200) note?: string | null;

  /** Cash a closed till has already counted, recorded again correctly: it goes in no till. Needs 'payment.cancel'. */
  @OptionalFlag() alreadyCounted?: boolean;
}

/** `POST /bookings/:id/cancel`. What is not refunded stays as a cancellation fee. */
export class CancelBookingDto {
  /** Required even when 0, so keeping the money is always a choice. */
  @RequiredAmount(later('المبلغ المُرجع للعميل', 'Montant du remboursement'))
  refundAmount: number;

  /**
   * Promised to the customer but not given back now: it stays written on the
   * booking until someone who may refund gives it back (decided 2026-12-27).
   */
  @OptionalAmount(later('المبلغ الباقي لإرجاعه للعميل', 'Montant restant à rendre')) refundLater?: number;

  /** What the page showed as paid: refused when a colleague received or gave back money since (paid-moved.ts). */
  @OptionalAmount(later('المبلغ المدفوع', 'Montant payé')) paidAmount?: number;

  /** How the refund is paid out; the booking's own method when left out. */
  @OptionalChoice(PAYMENT_METHODS) method?: string | null;

  /**
   * What the supplier kept (phase 1, piece 4). It becomes the cancelled
   * booking's cost, so the profit report sets it against the fee kept.
   * Left out, the cost stays as entered. Needs 'booking.cost'.
   */
  @OptionalAmount(later('ما احتفظ به المورد', 'Montant retenu par le fournisseur')) supplierKept?: number;
}

/** `GET /bookings`: one page of the bookings the caller may see. */
export class ListBookingsQueryDto extends PageQueryDto {
  /** Admins only: one branch, or "all". Staff always see their own (readScope). */
  @IsOptional()
  @IsString({ message: MSG.string })
  @MaxLength(50, { message: MSG.tooLong(50) })
  branchId?: string;

  /** Matches the booking number, customer, phone, PNR, destination or provider (case-insensitive). */
  @IsOptional()
  @TrimToUndefined()
  @IsString({ message: MSG.string })
  @MaxLength(100, { message: MSG.tooLong(100) })
  search?: string;

  @OptionalRequiredChoice(BOOKING_TYPES) type?: string;
  @OptionalRequiredChoice(BOOKING_STATUSES) status?: string;
  @OptionalRequiredChoice(PAYMENT_STATUSES) paymentStatus?: string;
  /** Only the cancelled bookings with money still to give back. */
  @OptionalRequiredChoice(['yes']) toGiveBack?: 'yes';

  @OptionalRequiredChoice(PERIODS) period?: (typeof PERIODS)[number];
  /** The date `period` looks at: travel date (default) or the day the booking was made. */
  @OptionalRequiredChoice(DATE_FIELDS) dateField?: (typeof DATE_FIELDS)[number];

  @OptionalRequiredChoice(BOOKING_SORTS) sort?: (typeof BOOKING_SORTS)[number];
  @OptionalRequiredChoice(SORT_DIRECTIONS) direction?: (typeof SORT_DIRECTIONS)[number];
}
