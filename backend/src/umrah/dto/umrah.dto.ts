import { PartialType } from '@nestjs/mapped-types';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Trim, TrimToUndefined } from '../../common/validation/transforms.js';
import { PageQueryDto } from '../../common/pagination.js';
import { MSG } from '../../common/validation/rules.js';
import {
  OptionalAmount,
  OptionalChoice,
  OptionalDate,
  OptionalRequiredChoice,
  OptionalText,
  OptionalTime,
  RequiredAmount,
} from '../../common/validation/fields.js';
import { PAYMENT_METHODS } from '../../finance/finance-rules.js';
import { MONEY_DIRECTIONS, SORT_DIRECTIONS } from '../../bookings/dto/booking.dto.js';

/**
 * Allowed values. Stored as English keys (the page shows Arabic labels) and
 * guarded by a database CHECK that must list exactly these values
 * (prisma/MIGRATIONS.md; db-guards.spec.ts).
 */
export const PACKAGE_STATUSES = ['draft', 'open', 'closed', 'completed'] as const;
export const ROOM_TYPES = ['quad', 'triple', 'double'] as const;
/** In the order a visa moves; `rejected` ends it. */
export const VISA_STATUSES = ['pending', 'passport_received', 'at_embassy', 'ready', 'delivered', 'rejected'] as const;

/** Sorting of the packages table (not stored). */
export const PACKAGE_SORTS = ['departure', 'name'] as const;

/** Largest group booked in one request, and largest package. */
export const MAX_GROUP_SIZE = 50;
export const MAX_CAPACITY = 10_000;

// ---------------------------------------------------------------------------
// Packages

export class CreatePackageDto {
  @Trim()
  @IsString({ message: MSG.string })
  @Length(1, 200, { message: 'اسم البرنامج مطلوب (200 حرف كحد أقصى)' })
  name: string;

  @OptionalRequiredChoice(PACKAGE_STATUSES) status?: string;

  @OptionalText(200) flight?: string | null;
  @OptionalDate() departure?: string | null;
  @OptionalTime() departureTime?: string | null;
  @OptionalText(200) departurePort?: string | null;
  @OptionalDate() returnDate?: string | null;
  @OptionalTime() returnTime?: string | null;
  @OptionalText(200) arrivalPort?: string | null;
  @OptionalText(200) makkahHotel?: string | null;
  @OptionalText(200) madinahHotel?: string | null;
  @OptionalText(200) guideName?: string | null;

  /** Seats; "" or null keep the default (50) / current value. */
  @IsOptional()
  @Transform(({ value }) => (value === '' || value === null ? undefined : typeof value === 'string' ? Number(value) : value))
  @IsInt({ message: 'السعة يجب أن تكون عدداً صحيحاً' })
  @Min(1, { message: 'السعة يجب أن تكون مقعداً واحداً على الأقل' })
  @Max(MAX_CAPACITY, { message: 'السعة كبيرة جداً' })
  capacity?: number;

  /** Price per person, by room type. Changing it does not touch places already booked. */
  @OptionalAmount('سعر الغرفة الرباعية') priceQuad?: number;
  @OptionalAmount('سعر الغرفة الثلاثية') priceTriple?: number;
  @OptionalAmount('سعر الغرفة الثنائية') priceDouble?: number;

  /** Cost per registered pilgrim, by item (used for the expected profit). */
  @OptionalAmount('تكلفة الطيران') costFlight?: number;
  @OptionalAmount('تكلفة الفندق') costHotel?: number;
  @OptionalAmount('تكلفة التأشيرة') costVisa?: number;
}

export class UpdatePackageDto extends PartialType(CreatePackageDto) {}

/** `GET /umrah`: one page of the agency's packages. */
export class ListPackagesQueryDto extends PageQueryDto {
  /** Matches the package, airline, guide, hotels, or a pilgrim or booking on it (case-insensitive). */
  @IsOptional()
  @TrimToUndefined()
  @IsString({ message: MSG.string })
  @MaxLength(100, { message: MSG.tooLong(100) })
  search?: string;

  @OptionalRequiredChoice(PACKAGE_STATUSES) status?: string;
  @OptionalRequiredChoice(PACKAGE_SORTS) sort?: (typeof PACKAGE_SORTS)[number];
  @OptionalRequiredChoice(SORT_DIRECTIONS) direction?: (typeof SORT_DIRECTIONS)[number];
}

// ---------------------------------------------------------------------------
// Bookings

/** One traveller. Names and passports come from their customer file. */
export class NewPilgrimDto {
  @IsUUID('all', { message: 'المعتمر غير صالح' })
  customerId: string;

  @IsIn(ROOM_TYPES, { message: 'نوع الغرفة غير صالح' })
  roomType: string;

  /** A price agreed for this person (child, discount); the package's price when left out. */
  @OptionalAmount('سعر المعتمر') price?: number;
}

/** `POST /umrah/:id/bookings`: places for one or more people, paid by one customer. */
export class CreateUmrahBookingDto {
  /** Who pays. They travel only if they are also listed in `pilgrims`. */
  @IsUUID('all', { message: 'يرجى اختيار العميل' })
  customerId: string;

  @IsArray({ message: 'قائمة المعتمرين غير صالحة' })
  @ArrayMinSize(1, { message: 'يرجى اختيار معتمر واحد على الأقل' })
  @ArrayMaxSize(MAX_GROUP_SIZE, { message: `لا يمكن تسجيل أكثر من ${MAX_GROUP_SIZE} معتمراً في عملية واحدة` })
  @ArrayUnique((p: NewPilgrimDto) => p?.customerId, { message: 'لا يمكن تسجيل المعتمر نفسه مرتين' })
  @ValidateNested({ each: true, message: 'قائمة المعتمرين غير صالحة' })
  @Type(() => NewPilgrimDto)
  pilgrims: NewPilgrimDto[];

  /** Received now; later payments go to POST /umrah/bookings/:id/payments. */
  @OptionalAmount('المبلغ المدفوع') paidAmount?: number;
  @OptionalChoice(PAYMENT_METHODS) paymentMethod?: string | null;
  @OptionalText(5000) notes?: string | null;
}

/** `POST /umrah/bookings/:id/payments`: money received from, or given back to, the payer now. */
export class UmrahPaymentDto {
  @IsIn(MONEY_DIRECTIONS, { message: 'نوع العملية غير صالح' })
  direction: (typeof MONEY_DIRECTIONS)[number];

  /** The amount of this movement, not the new total. */
  @RequiredAmount('المبلغ', { positive: true })
  amount: number;

  @IsIn(PAYMENT_METHODS, { message: 'طريقة الدفع غير صالحة' })
  method: string;

  /** Cheque or transfer number, or anything worth reading next to the entry. */
  @OptionalText(200) note?: string | null;
}

/**
 * `POST /umrah/bookings/:id/withdraw`: frees the places of some or all of
 * the booking's pilgrims. What was paid beyond the price of those who stay
 * is refunded or kept as a fee.
 */
export class WithdrawPilgrimsDto {
  @IsArray({ message: 'قائمة المعتمرين غير صالحة' })
  @ArrayMinSize(1, { message: 'يرجى اختيار معتمر واحد على الأقل' })
  @ArrayMaxSize(MAX_GROUP_SIZE, { message: 'قائمة المعتمرين طويلة جداً' })
  @ArrayUnique({ message: 'المعتمر مكرر في القائمة' })
  @IsUUID('all', { each: true, message: 'المعتمر غير صالح' })
  pilgrimIds: string[];

  /** Required even when 0, so keeping the money is always a choice. */
  @RequiredAmount('مبلغ الاسترجاع')
  refundAmount: number;

  /** How the refund is paid out; the booking's last method when left out. */
  @OptionalChoice(PAYMENT_METHODS) method?: string | null;
}

/** `PATCH /umrah/pilgrims/:id`: visa, room, bus or price. Personal details are edited on the customer file. */
export class UpdatePilgrimDto {
  @OptionalRequiredChoice(VISA_STATUSES) visaStatus?: string;
  @OptionalText(50) visaNumber?: string | null;
  /** Changing the type clears the room number unless a new one is sent. */
  @OptionalRequiredChoice(ROOM_TYPES) roomType?: string;
  @OptionalText(20) roomNumber?: string | null;
  @OptionalText(20) busNumber?: string | null;
  @OptionalAmount('سعر المعتمر') price?: number;
}
