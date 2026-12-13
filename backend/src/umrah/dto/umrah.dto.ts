import { PartialType } from '@nestjs/mapped-types';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { Trim } from '../../common/validation/transforms.js';
import { stack } from '../../common/validation/stack.js';
import { MSG } from '../../common/validation/rules.js';
import {
  OptionalAmount,
  OptionalDate,
  OptionalTime,
  OptionalId,
  OptionalRequiredChoice,
  OptionalText,
} from '../../common/validation/fields.js';

/**
 * Allowed values, from the Umrah page selects and the stored rows.
 * Stored as text and guarded by a database CHECK that must list exactly
 * these values (prisma/MIGRATIONS.md; db-guards.spec.ts). English keys with
 * Arabic labels come with the page rewrites (roadmap steps 12-14).
 * 'مكتمل' appears in the page's sample data and is kept as valid.
 */
export const PACKAGE_STATUSES = ['مسودة', 'مفتوح للتسجيل', 'مغلق', 'مكتمل'] as const;
export const ROOM_TYPES = ['quad', 'triple', 'double'] as const;
export const VISA_STATUSES = ['قيد المعالجة', 'جواز مستلم', 'في السفارة', 'جاهزة', 'تم التسليم'] as const;

/** Largest group booked in one request, and largest package. */
export const MAX_GROUP_SIZE = 50;
export const MAX_CAPACITY = 10_000;

/** Required, trimmed text for a NOT NULL column; omitted on update = unchanged. */
const NonEmptyText = (max: number, message: string) =>
  stack(Trim(), IsString({ message: MSG.string }), Length(1, max, { message }));

// ---------------------------------------------------------------------------
// Packages

/** Price per person, by room type. */
export class RoomPricesDto {
  @OptionalAmount('سعر الغرفة الرباعية') quad?: number;
  @OptionalAmount('سعر الغرفة الثلاثية') triple?: number;
  @OptionalAmount('سعر الغرفة الثنائية') double?: number;
}

/** Cost per person, by item (used for the package margin). */
export class PackageCostsDto {
  @OptionalAmount('تكلفة الطيران') flight?: number;
  @OptionalAmount('تكلفة الفندق') hotel?: number;
  @OptionalAmount('تكلفة التأشيرة') visa?: number;
}

export class CreatePackageDto {
  @NonEmptyText(200, 'اسم البرنامج مطلوب (200 حرف كحد أقصى)')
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

  @IsOptional()
  @IsObject({ message: 'الأسعار غير صالحة' })
  @ValidateNested()
  @Type(() => RoomPricesDto)
  prices?: RoomPricesDto;

  @IsOptional()
  @IsObject({ message: 'التكاليف غير صالحة' })
  @ValidateNested()
  @Type(() => PackageCostsDto)
  costs?: PackageCostsDto;
}

export class UpdatePackageDto extends PartialType(CreatePackageDto) {}

// ---------------------------------------------------------------------------
// Booking customers onto a package

/** Only the id is read: names, passports... are loaded from the customer file. */
export class BookingMemberDto {
  @IsUUID('all', { message: 'العميل غير صالح' })
  id: string;
}

/**
 * What the page sends to book a customer and selected family members.
 * `pricePerPerson` and `amount` are no longer trusted: the server takes the
 * package's price for the room type.
 */
export class BookPackageDto {
  /** The paying customer; pilgrims are linked to this customer's file. */
  @IsUUID('all', { message: 'يرجى اختيار العميل' })
  customerId: string;

  @IsArray({ message: 'قائمة المعتمرين غير صالحة' })
  @ArrayMinSize(1, { message: 'يرجى اختيار معتمر واحد على الأقل' })
  @ArrayMaxSize(MAX_GROUP_SIZE, { message: `لا يمكن تسجيل أكثر من ${MAX_GROUP_SIZE} معتمراً في عملية واحدة` })
  @ValidateNested({ each: true })
  @Type(() => BookingMemberDto)
  membersToBook: BookingMemberDto[];

  @IsIn(ROOM_TYPES, { message: 'نوع الغرفة غير صالح' })
  roomType: string;

  /** Paid now (an income entry is recorded) or later. */
  @IsBoolean({ message: 'حالة الدفع غير صالحة' })
  isPaid: boolean;

  @OptionalText(50) visaNumber?: string | null;
}

/** Cancelling one pilgrim; the refund is what that pilgrim actually paid. */
export class CancelBookingDto {
  @IsUUID('all', { message: 'المعتمر غير صالح' })
  pilgrimId: string;
}

// ---------------------------------------------------------------------------
// Pilgrims (manifest)

/** Manifest fields shared by create and update. Money and package changes are not edits. */
class PilgrimFieldsDto {
  @OptionalDate() dateOfBirth?: string | null;
  @IsOptional() @NonEmptyText(100, MSG.tooLong(100)) nationality?: string;
  @OptionalText(50) passport?: string | null;
  @OptionalRequiredChoice(VISA_STATUSES) visaStatus?: string;
  @OptionalText(50) visaNumber?: string | null;
  @OptionalRequiredChoice(ROOM_TYPES) roomType?: string;
  @OptionalText(20) roomNumber?: string | null;
  @OptionalText(20) busNumber?: string | null;
}

/** Editing a manifest line (visa, room, bus...). */
export class UpdatePilgrimDto extends PilgrimFieldsDto {
  @IsOptional() @NonEmptyText(200, 'اسم المعتمر مطلوب (200 حرف كحد أقصى)') name?: string;
}

/** Adding one pilgrim by hand (API only; the page books through customers). */
export class CreatePilgrimDto extends PilgrimFieldsDto {
  @NonEmptyText(200, 'اسم المعتمر مطلوب (200 حرف كحد أقصى)')
  name: string;

  @OptionalId('العميل غير صالح') linkedCustomerId?: string | null;

  /** Amount received now; recorded as an income entry. */
  @OptionalAmount('المبلغ المدفوع') pricePaid?: number;
}
