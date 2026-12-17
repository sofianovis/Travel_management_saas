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
import { later } from '../../common/i18n/language.js';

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
  @Length(1, 200, { message: later('اسم البرنامج مطلوب (200 حرف كحد أقصى)', 'Le nom du programme est obligatoire (200 caractères au maximum)') })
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
  @IsInt({ message: later('السعة يجب أن تكون عدداً صحيحاً', 'Le nombre de places doit être un nombre entier') })
  @Min(1, { message: later('السعة يجب أن تكون مقعداً واحداً على الأقل', 'Il faut au moins une place') })
  @Max(MAX_CAPACITY, { message: later('السعة كبيرة جداً', 'Le nombre de places est trop grand') })
  capacity?: number;

  /** Price per person, by room type. Changing it does not touch places already booked. */
  @OptionalAmount(later('سعر الغرفة الرباعية', 'Prix en chambre quadruple')) priceQuad?: number;
  @OptionalAmount(later('سعر الغرفة الثلاثية', 'Prix en chambre triple')) priceTriple?: number;
  @OptionalAmount(later('سعر الغرفة الثنائية', 'Prix en chambre double')) priceDouble?: number;

  /** Cost per registered pilgrim, by item (used for the expected profit). */
  @OptionalAmount(later('تكلفة الطيران', 'Coût du vol')) costFlight?: number;
  @OptionalAmount(later('تكلفة الفندق', 'Coût de l’hôtel')) costHotel?: number;
  @OptionalAmount(later('تكلفة التأشيرة', 'Coût du visa')) costVisa?: number;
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
  @IsUUID('all', { message: later('المعتمر غير صالح', 'Pèlerin non valide') })
  customerId: string;

  @IsIn(ROOM_TYPES, { message: later('نوع الغرفة غير صالح', 'Type de chambre non valide') })
  roomType: string;

  /** A price agreed for this person (child, discount); the package's price when left out. */
  @OptionalAmount(later('سعر المعتمر', 'Prix du pèlerin')) price?: number;
}

/** `POST /umrah/:id/bookings`: places for one or more people, paid by one customer. */
export class CreateUmrahBookingDto {
  /** Who pays. They travel only if they are also listed in `pilgrims`. */
  @IsUUID('all', { message: later('يرجى اختيار العميل', 'Choisissez le client') })
  customerId: string;

  @IsArray({ message: later('قائمة المعتمرين غير صالحة', 'Liste de pèlerins non valide') })
  @ArrayMinSize(1, { message: later('يرجى اختيار معتمر واحد على الأقل', 'Choisissez au moins un pèlerin') })
  @ArrayMaxSize(MAX_GROUP_SIZE, { message: later(
    `لا يمكن تسجيل أكثر من ${MAX_GROUP_SIZE} معتمراً في عملية واحدة`,
    `Pas plus de ${MAX_GROUP_SIZE} pèlerins par réservation`,
  ) })
  @ArrayUnique((p: NewPilgrimDto) => p?.customerId, { message: later(
    'لا يمكن تسجيل المعتمر نفسه مرتين',
    'Le même pèlerin ne peut pas être inscrit deux fois',
  ) })
  @ValidateNested({ each: true, message: later('قائمة المعتمرين غير صالحة', 'Liste de pèlerins non valide') })
  @Type(() => NewPilgrimDto)
  pilgrims: NewPilgrimDto[];

  /** Received now; later payments go to POST /umrah/bookings/:id/payments. */
  @OptionalAmount(later('المبلغ المدفوع', 'Montant payé')) paidAmount?: number;
  @OptionalChoice(PAYMENT_METHODS) paymentMethod?: string | null;
  @OptionalText(5000) notes?: string | null;
}

/** `POST /umrah/bookings/:id/payments`: money received from, or given back to, the payer now. */
export class UmrahPaymentDto {
  @IsIn(MONEY_DIRECTIONS, { message: later('نوع العملية غير صالح', 'Type d’opération non valide') })
  direction: (typeof MONEY_DIRECTIONS)[number];

  /** The amount of this movement, not the new total. */
  @RequiredAmount(later('المبلغ', 'Montant'), { positive: true })
  amount: number;

  @IsIn(PAYMENT_METHODS, { message: later('طريقة الدفع غير صالحة', 'Mode de paiement non valide') })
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
  @IsArray({ message: later('قائمة المعتمرين غير صالحة', 'Liste de pèlerins non valide') })
  @ArrayMinSize(1, { message: later('يرجى اختيار معتمر واحد على الأقل', 'Choisissez au moins un pèlerin') })
  @ArrayMaxSize(MAX_GROUP_SIZE, { message: later('قائمة المعتمرين طويلة جداً', 'La liste de pèlerins est trop longue') })
  @ArrayUnique({ message: later('المعتمر مكرر في القائمة', 'Un pèlerin figure deux fois dans la liste') })
  @IsUUID('all', { each: true, message: later('المعتمر غير صالح', 'Pèlerin non valide') })
  pilgrimIds: string[];

  /** Required even when 0, so keeping the money is always a choice. */
  @RequiredAmount(later('مبلغ الاسترجاع', 'Montant du remboursement'))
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
  @OptionalAmount(later('سعر المعتمر', 'Prix du pèlerin')) price?: number;
}
