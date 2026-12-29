import { PartialType } from '@nestjs/mapped-types';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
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
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { Trim, TrimToUndefined } from '../../common/validation/transforms.js';
import { PageQueryDto } from '../../common/pagination.js';
import { MSG } from '../../common/validation/rules.js';
import { stack } from '../../common/validation/stack.js';
import {
  CalendarDate,
  OptionalAmount,
  OptionalChoice,
  OptionalDate,
  OptionalFlag,
  OptionalId,
  OptionalLines,
  OptionalPhone,
  OptionalRequiredChoice,
  OptionalText,
  OptionalTime,
  OptionalWhole,
  RequiredAmount,
} from '../../common/validation/fields.js';
import { PAYMENT_METHODS } from '../../finance/finance-rules.js';
import { MONEY_DIRECTIONS, SORT_DIRECTIONS } from '../../bookings/dto/booking.dto.js';
import { later } from '../../common/i18n/language.js';
import { OptionalBase, type Base } from '../../common/saving/record-edits.js';
import { MAHRAM_RELATIONS } from '../umrah-mahram.js';
import { MAX_INSTALMENTS } from '../umrah-instalments.js';
import { SEASONS } from '../umrah-season.js';
import { OptionalTerms, UmrahTermsDto } from './umrah-terms.dto.js';

/**
 * Allowed values. Stored as English keys (the page shows Arabic labels) and
 * guarded by a database CHECK that must list exactly these values
 * (prisma/MIGRATIONS.md; db-guards.spec.ts).
 */
export const PACKAGE_STATUSES = ['draft', 'open', 'closed', 'completed'] as const;
/** Cheapest first: a new traveller starts in the first one the package sells. */
export const ROOM_TYPES = ['quint', 'quad', 'triple', 'double', 'single'] as const;
/** Decides the price, and whether they take a seat and a bed (umrah-rules.ts). */
export const PILGRIM_KINDS = ['adult', 'child_bed', 'child_no_bed', 'infant'] as const;

/** Where a hotel stay is; "other" comes with the city's name. */
export const STAY_CITIES = ['makkah', 'madinah', 'jeddah', 'other'] as const;
export const STAY_MEALS = ['none', 'breakfast', 'half_board', 'full_board'] as const;

/** Sorting of the packages table (not stored). 'next': the next departure first (umrah-package-order.ts); it has no direction. */
export const PACKAGE_SORTS = ['next', 'departure', 'name'] as const;

/** Largest group booked in one request, and largest package. */
export const MAX_GROUP_SIZE = 50;
export const MAX_CAPACITY = 10_000;

/** Limits of an offer; those of numbers are also database CHECKs (db-guards.spec.ts compares them). */
export const MAX_STAYS = 10;
export const STAY_NIGHTS = { min: 1, max: 90 } as const;
/** Metres to the Haram. */
export const STAY_DISTANCE = { min: 0, max: 50_000 } as const;
export const TRIP_DAY = { min: 1, max: 90 } as const;
const OFFER_LIST = { lines: 40, length: 200 } as const;

// ---------------------------------------------------------------------------
// Packages

/** One hotel stay. It is always sent whole: what is left out is cleared. */
export class UmrahStayDto {
  /** The stored stay this one replaces; left out for a new one. */
  @IsOptional()
  @TrimToUndefined()
  @IsUUID('all', { message: later('الإقامة غير صالحة', 'Séjour non valide') })
  id?: string;

  @IsIn(STAY_CITIES, { message: later('اختر المدينة', 'Choisissez la ville') })
  city: string;

  /** Only for "other", and then required. */
  @ValidateIf((stay: UmrahStayDto) => stay.city === 'other')
  @Trim()
  @IsString({ message: MSG.string })
  @Length(1, 100, { message: later('اسم المدينة مطلوب (100 حرف كحد أقصى)', 'Le nom de la ville est obligatoire (100 caractères au maximum)') })
  otherCity?: string | null;

  @OptionalText(200) hotel?: string | null;
  @OptionalDate() arrival?: string | null;

  @OptionalWhole(STAY_NIGHTS, later(
    `عدد الليالي يجب أن يكون بين ${STAY_NIGHTS.min} و ${STAY_NIGHTS.max}`,
    `Le nombre de nuits doit être compris entre ${STAY_NIGHTS.min} et ${STAY_NIGHTS.max}`,
  ))
  nights?: number | null;

  /** Metres to the Haram; dropped in the cities that have none. */
  @OptionalWhole(STAY_DISTANCE, later(
    `المسافة يجب أن تكون بالأمتار، بين ${STAY_DISTANCE.min} و ${STAY_DISTANCE.max}`,
    `La distance se saisit en mètres, entre ${STAY_DISTANCE.min} et ${STAY_DISTANCE.max}`,
  ))
  distance?: number | null;

  @OptionalChoice(STAY_MEALS) meals?: string | null;
}

const DAY_MESSAGE = later(
  `رقم اليوم يجب أن يكون بين ${TRIP_DAY.min} و ${TRIP_DAY.max}`,
  `Le numéro du jour doit être compris entre ${TRIP_DAY.min} et ${TRIP_DAY.max}`,
);

/** What happens on one day of the trip; day 1 is the day of departure. */
export class UmrahDayDto {
  @Transform(({ value }) => (typeof value === 'string' && value.trim() !== '' ? Number(value) : value))
  @IsInt({ message: DAY_MESSAGE })
  @Min(TRIP_DAY.min, { message: DAY_MESSAGE })
  @Max(TRIP_DAY.max, { message: DAY_MESSAGE })
  day: number;

  @Trim()
  @IsString({ message: MSG.string })
  @Length(1, 2000, { message: later('اكتب برنامج اليوم (2000 حرف كحد أقصى)', 'Écrivez le programme du jour (2000 caractères au maximum)') })
  details: string;
}

export class CreatePackageDto {
  @Trim()
  @IsString({ message: MSG.string })
  @Length(1, 200, { message: later('اسم البرنامج مطلوب (200 حرف كحد أقصى)', 'Le nom du programme est obligatoire (200 caractères au maximum)') })
  name: string;

  @OptionalRequiredChoice(PACKAGE_STATUSES) status?: string;

  /** The flight it travels on. The trip fields below are then the flight's, and those sent are ignored. */
  @OptionalId(later('الرحلة الجوية غير صالحة', 'Vol non valide')) flightId?: string | null;

  @OptionalText(200) airline?: string | null;
  @OptionalDate() departure?: string | null;
  @OptionalTime() departureTime?: string | null;
  @OptionalText(200) departurePort?: string | null;
  @OptionalDate() returnDate?: string | null;
  @OptionalTime() returnTime?: string | null;
  @OptionalText(200) arrivalPort?: string | null;
  @OptionalText(200) guideName?: string | null;
  @OptionalPhone() guidePhone?: string | null;
  @OptionalPhone() guidePhoneSaudi?: string | null;

  /** Hijri year. Proposed from the departure when left out on creation. */
  @OptionalWhole(SEASONS, later('الموسم غير صالح (مثال: 1448)', 'Saison non valide (exemple : 1448)'), { required: true })
  season?: number;

  /** Every hotel stay, in the order of the trip; stored ones left out are removed. */
  @IsOptional()
  @IsArray({ message: later('قائمة الفنادق غير صالحة', 'Liste d’hôtels non valide') })
  @ArrayMaxSize(MAX_STAYS, { message: later(`لا يمكن إدخال أكثر من ${MAX_STAYS} فنادق`, `Pas plus de ${MAX_STAYS} hôtels`) })
  @ValidateNested({ each: true, message: later('قائمة الفنادق غير صالحة', 'Liste d’hôtels non valide') })
  @Type(() => UmrahStayDto)
  stays?: UmrahStayDto[];

  /** The whole programme, day by day; days without anything to say are left out. */
  @IsOptional()
  @IsArray({ message: later('برنامج الأيام غير صالح', 'Programme des jours non valide') })
  @ArrayMaxSize(TRIP_DAY.max, { message: DAY_MESSAGE })
  @ArrayUnique((entry: UmrahDayDto | null) => entry?.day, { message: later('اليوم نفسه مكرر في البرنامج', 'Un même jour figure deux fois dans le programme') })
  @ValidateNested({ each: true, message: later('برنامج الأيام غير صالح', 'Programme des jours non valide') })
  @Type(() => UmrahDayDto)
  days?: UmrahDayDto[];

  /** What the price covers, and what it does not. */
  @OptionalLines(OFFER_LIST) included?: string[];
  @OptionalLines(OFFER_LIST) excluded?: string[];

  /** Deposit, balance date and cancellation steps, whole. A new programme starts with the agency's when left out. */
  @OptionalTerms() terms?: UmrahTermsDto | null;

  /** Seats (infants take none); "" or null keep the default (50) / current value. */
  @IsOptional()
  @Transform(({ value }) => (value === '' || value === null ? undefined : typeof value === 'string' ? Number(value) : value))
  @IsInt({ message: later('السعة يجب أن تكون عدداً صحيحاً', 'Le nombre de places doit être un nombre entier') })
  @Min(1, { message: later('السعة يجب أن تكون مقعداً واحداً على الأقل', 'Il faut au moins une place') })
  @Max(MAX_CAPACITY, { message: later('السعة كبيرة جداً', 'Le nombre de places est trop grand') })
  capacity?: number;

  /** Price per person: an adult by room type, the others whatever the room. Changing it does not touch places already booked. */
  @OptionalAmount(later('سعر الغرفة الخماسية', 'Prix en chambre quintuple')) priceQuint?: number;
  @OptionalAmount(later('سعر الغرفة الرباعية', 'Prix en chambre quadruple')) priceQuad?: number;
  @OptionalAmount(later('سعر الغرفة الثلاثية', 'Prix en chambre triple')) priceTriple?: number;
  @OptionalAmount(later('سعر الغرفة الثنائية', 'Prix en chambre double')) priceDouble?: number;
  @OptionalAmount(later('سعر الغرفة الفردية', 'Prix en chambre individuelle')) priceSingle?: number;
  @OptionalAmount(later('سعر الطفل بسرير', 'Prix d’un enfant avec lit')) priceChildBed?: number;
  @OptionalAmount(later('سعر الطفل بدون سرير', 'Prix d’un enfant sans lit')) priceChildNoBed?: number;
  @OptionalAmount(later('سعر الرضيع', 'Prix d’un bébé')) priceInfant?: number;

  /** Cost per person, by item (used for the expected profit). The hotel's is for one person in each room type. */
  @OptionalAmount(later('تكلفة الطيران', 'Coût du vol')) costFlight?: number;
  @OptionalAmount(later('تكلفة طيران الرضيع', 'Coût du vol d’un bébé')) costFlightInfant?: number;
  @OptionalAmount(later('تكلفة التأشيرة', 'Coût du visa')) costVisa?: number;
  @OptionalAmount(later('تكلفة الفندق في الخماسية', 'Coût de l’hôtel en quintuple')) costHotelQuint?: number;
  @OptionalAmount(later('تكلفة الفندق في الرباعية', 'Coût de l’hôtel en quadruple')) costHotelQuad?: number;
  @OptionalAmount(later('تكلفة الفندق في الثلاثية', 'Coût de l’hôtel en triple')) costHotelTriple?: number;
  @OptionalAmount(later('تكلفة الفندق في الثنائية', 'Coût de l’hôtel en double')) costHotelDouble?: number;
  @OptionalAmount(later('تكلفة الفندق في الفردية', 'Coût de l’hôtel en individuelle')) costHotelSingle?: number;
}

export class UpdatePackageDto extends PartialType(CreatePackageDto) {
  /** What the fields sent held when the page read them (docs/SAVING.md). */
  @OptionalBase() base?: Base;
}

/** Limits a list or its numbers to one season; every season when left out. */
export class SeasonQueryDto {
  @OptionalWhole(SEASONS, later('الموسم غير صالح', 'Saison non valide'), { required: true })
  season?: number;
}

/** `GET /umrah`: one page of the agency's packages. */
export class ListPackagesQueryDto extends PageQueryDto {
  /** Matches the package, airline, flight number, guide, hotels, or a pilgrim or booking on it (case-insensitive). */
  @IsOptional()
  @TrimToUndefined()
  @IsString({ message: MSG.string })
  @MaxLength(100, { message: MSG.tooLong(100) })
  search?: string;

  @OptionalWhole(SEASONS, later('الموسم غير صالح', 'Saison non valide'), { required: true }) season?: number;
  @OptionalRequiredChoice(PACKAGE_STATUSES) status?: string;
  @OptionalRequiredChoice(PACKAGE_SORTS) sort?: (typeof PACKAGE_SORTS)[number];
  @OptionalRequiredChoice(SORT_DIRECTIONS) direction?: (typeof SORT_DIRECTIONS)[number];
}

// ---------------------------------------------------------------------------
// Bookings

/** A payment to come: a day and an amount. */
export class InstalmentDto {
  @CalendarDate() dueOn: string;
  @RequiredAmount(later('مبلغ الدفعة', 'Montant du paiement'), { positive: true }) amount: number;
}

/** What is left to pay, whole: what was already paid is not in it. */
const PlanOfPayments = () => {
  const message = later('آجال الدفع غير صالحة', 'Échéances non valides');
  return stack(
    IsArray({ message }),
    ArrayMinSize(1, { message: later('أدخل دفعة واحدة على الأقل', 'Indiquez au moins un paiement') }),
    ArrayMaxSize(MAX_INSTALMENTS, { message: later(`لا يمكن إدخال أكثر من ${MAX_INSTALMENTS} دفعة`, `Pas plus de ${MAX_INSTALMENTS} paiements`) }),
    ArrayUnique((line: InstalmentDto | null) => line?.dueOn, { message: later('دفعتان لهما التاريخ نفسه', 'Deux paiements ont la même date') }),
    ValidateNested({ each: true, message }),
    Type(() => InstalmentDto),
  );
};

/** `PATCH /umrah/bookings/:id/instalments`: the dates and amounts of what is left to pay. */
export class InstalmentsDto {
  @PlanOfPayments() instalments: InstalmentDto[];

  /** What the fields sent held when the page read them (docs/SAVING.md). */
  @OptionalBase() base?: Base;
}

/** One traveller. Names and passports come from their customer file. */
export class NewPilgrimDto {
  @IsUUID('all', { message: later('المعتمر غير صالح', 'Pèlerin non valide') })
  customerId: string;

  @IsIn(ROOM_TYPES, { message: later('نوع الغرفة غير صالح', 'Type de chambre non valide') })
  roomType: string;

  /** An adult when left out. The room type of a child without a bed or an infant is kept, but has no effect. */
  @OptionalRequiredChoice(PILGRIM_KINDS) kind?: string;

  /** A price agreed for this person; the package's price when left out. */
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
  /** How the rest will be paid; as the programme's terms propose when left out. */
  @IsOptional() @PlanOfPayments() instalments?: InstalmentDto[];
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

  /** Cash a closed till has already counted, recorded again correctly: it goes in no till. Needs 'payment.cancel'. */
  @OptionalFlag() alreadyCounted?: boolean;
}

/**
 * `POST /umrah/bookings/:id/withdraw`: frees the places of some or all of
 * the booking's pilgrims. What was paid beyond the price of those who stay
 * is refunded or kept as a fee. The programme's cancellation steps say how
 * much; only someone who may refund decides otherwise.
 */
export class WithdrawPilgrimsDto {
  @IsArray({ message: later('قائمة المعتمرين غير صالحة', 'Liste de pèlerins non valide') })
  @ArrayMinSize(1, { message: later('يرجى اختيار معتمر واحد على الأقل', 'Choisissez au moins un pèlerin') })
  @ArrayMaxSize(MAX_GROUP_SIZE, { message: later('قائمة المعتمرين طويلة جداً', 'La liste de pèlerins est trop longue') })
  @ArrayUnique({ message: later('المعتمر مكرر في القائمة', 'Un pèlerin figure deux fois dans la liste') })
  @IsUUID('all', { each: true, message: later('المعتمر غير صالح', 'Pèlerin non valide') })
  pilgrimIds: string[];

  /** Required even when 0, so keeping the money is always a choice. */
  @RequiredAmount(later('المبلغ المُرجع للعميل', 'Montant du remboursement'))
  refundAmount: number;

  /** The part of the fee that payments do not cover, added to what the booking owes. What the terms say when left out. */
  @OptionalAmount(later('المبلغ المضاف إلى الفاتورة', 'Montant ajouté à la facture')) addedFee?: number;

  /** Owed to the customer but not given back now. When left out: what the terms give back, less `refundAmount`. */
  @OptionalAmount(later('المبلغ الباقي لإرجاعه للعميل', 'Montant restant à rendre')) refundLater?: number;

  /** What the page showed as paid: refused when a colleague received or gave back money since (paid-moved.ts). */
  @OptionalAmount(later('المبلغ المدفوع', 'Montant payé')) paidAmount?: number;

  /** How the refund is paid out; the booking's last method when left out. */
  @OptionalChoice(PAYMENT_METHODS) method?: string | null;
}

/** Who a pilgrim travels with: always both, so a relation is never left from someone else. */
export class MahramDto {
  @IsUUID('all', { message: later('المحرم غير صالح', 'Mahram non valide') })
  pilgrimId: string;

  @IsIn(MAHRAM_RELATIONS, { message: later('يرجى اختيار صلة القرابة', 'Choisissez le lien de parenté') })
  relation: string;
}

/** `PATCH /umrah/bookings/:id/contract`: one contract signed for everyone on the booking, or not any more. */
export class BookingContractDto {
  @IsBoolean({ message: MSG.invalidChoice })
  signed: boolean;
}

/** `PATCH /umrah/pilgrims/:id`: kind, type of room, bus, mahram, papers or price. Personal details are edited on the customer file, the visa with the other steps (umrah-step.dto.ts). */
export class UpdatePilgrimDto {
  /** The price agreed stays, unless a new one is sent. */
  @OptionalRequiredChoice(PILGRIM_KINDS) kind?: string;
  /** What they pay for. Where they sleep is arranged by hotel (umrah-room.dto.ts) and stays as it is. */
  @OptionalRequiredChoice(ROOM_TYPES) roomType?: string;
  @OptionalText(20) busNumber?: string | null;
  @OptionalAmount(later('سعر المعتمر', 'Prix du pèlerin')) price?: number;

  /** Null: none, and no trace of one who withdrew. */
  @IsOptional()
  @IsObject({ message: later('المحرم غير صالح', 'Mahram non valide') })
  @ValidateNested({ message: later('المحرم غير صالح', 'Mahram non valide') })
  @Type(() => MahramDto)
  mahram?: MahramDto | null;

  /** Papers kept in the agency's folder: staff say they hold them. */
  @OptionalFlag() contractSigned?: boolean;
  @OptionalFlag() parentalConsent?: boolean;
}
