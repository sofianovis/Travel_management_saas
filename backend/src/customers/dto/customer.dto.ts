import { PartialType } from '@nestjs/mapped-types';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  Length,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { Trim, TrimToNull, TrimToUndefined } from '../../common/validation/transforms.js';
import { PageQueryDto } from '../../common/pagination.js';
import { MSG } from '../../common/validation/rules.js';
import {
  OptionalChoice,
  OptionalDate,
  OptionalId,
  OptionalPhone,
  OptionalRequiredChoice,
  OptionalText,
} from '../../common/validation/fields.js';

/**
 * Allowed values. Stored as English keys (the page shows Arabic labels) and
 * guarded by a database CHECK that must list exactly these values
 * (prisma/MIGRATIONS.md; db-guards.spec.ts). The legacy 'عادي' type and the
 * Arabic genders were rewritten by the step 14 migration.
 */
export const CUSTOMER_TYPES = ['Regular', 'VIP', 'Corporate'] as const;
export const GENDERS = ['male', 'female'] as const;
export const BLOOD_TYPES = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'] as const;

const MAX_TAGS = 20;
const MAX_FOLLOW_UPS = 200;

/** A follow-up note on a customer (stored in the `followUps` JSON column). */
export class FollowUpDto {
  @IsNotEmpty({ message: 'معرّف المتابعة مطلوب' })
  @IsString({ message: MSG.string })
  @MaxLength(50, { message: MSG.tooLong(50) })
  id: string;

  @Trim()
  @IsNotEmpty({ message: 'نص المتابعة مطلوب' })
  @IsString({ message: MSG.string })
  @MaxLength(1000, { message: MSG.tooLong(1000) })
  text: string;

  @IsISO8601({}, { message: MSG.date })
  date: string;

  @IsBoolean({ message: 'حالة المتابعة غير صالحة' })
  isDone: boolean;
}

/**
 * Customer fields a user may set. `agencyId`, `joined` and relations are
 * never accepted from the client.
 */
export class CreateCustomerDto {
  // ---- Names -------------------------------------------------------------
  /** Full Arabic name; the page builds it from first + last name. */
  @Trim()
  @IsString({ message: MSG.string })
  @Length(2, 200, { message: 'اسم العميل مطلوب (بين 2 و 200 حرف)' })
  name: string;

  @OptionalText(200) nameLatin?: string | null;
  @OptionalText(100) firstName?: string | null;
  @OptionalText(100) lastName?: string | null;
  @OptionalText(100) firstNameLatin?: string | null;
  @OptionalText(100) lastNameLatin?: string | null;

  // ---- Contacts ----------------------------------------------------------
  @OptionalPhone() phone?: string | null;
  @OptionalPhone() whatsapp?: string | null;

  @IsOptional()
  @TrimToNull()
  @IsEmail({}, { message: MSG.email })
  @MaxLength(254, { message: MSG.tooLong(254) })
  email?: string | null;

  // ---- Classification ----------------------------------------------------
  /** Non-nullable column: blank means "keep the current / default value". */
  @OptionalRequiredChoice(CUSTOMER_TYPES) type?: string;

  @IsOptional()
  @Transform(({ value }) => (value === null ? undefined : value))
  @IsArray({ message: 'الوسوم يجب أن تكون قائمة' })
  @ArrayMaxSize(MAX_TAGS, { message: `الحد الأقصى ${MAX_TAGS} وسماً` })
  @IsString({ each: true, message: MSG.string })
  @MaxLength(50, { each: true, message: MSG.tooLong(50) })
  tags?: string[];

  // ---- Demographics ------------------------------------------------------
  @OptionalChoice(GENDERS) gender?: string | null;
  @OptionalText(300) address?: string | null;
  @OptionalText(100) wilaya?: string | null;
  @OptionalChoice(BLOOD_TYPES) bloodType?: string | null;
  @OptionalText(50) nationality?: string | null;
  @OptionalDate() dateOfBirth?: string | null;
  @OptionalText(100) placeOfBirth?: string | null;
  /** National identification number. Format check pending business confirmation. */
  @OptionalText(30) nin?: string | null;

  // ---- Passport ----------------------------------------------------------
  @OptionalText(30) passport?: string | null;
  @OptionalDate() passportIssue?: string | null;
  @OptionalDate() passportExpiry?: string | null;

  // ---- Mahram (required companion for some Hajj/Umrah pilgrims) -----------
  @OptionalText(200) mahramName?: string | null;
  @OptionalText(50) mahramRelation?: string | null;

  // ---- Health & notes ----------------------------------------------------
  @OptionalText(2000) healthIssues?: string | null;
  @OptionalText(5000) notes?: string | null;

  // ---- Family ------------------------------------------------------------
  @OptionalText(50) familyId?: string | null;
  @OptionalText(50) familyRelation?: string | null;

  // ---- Files (uploaded first via POST /files; "" or null removes) ------
  @OptionalId('الصورة الشخصية غير صالحة') photoFileId?: string | null;
  @OptionalId('صورة الجواز غير صالحة') passportFileId?: string | null;

  // ---- Follow-ups --------------------------------------------------------
  @IsOptional()
  @IsArray({ message: 'المتابعات يجب أن تكون قائمة' })
  @ArrayMaxSize(MAX_FOLLOW_UPS, { message: `الحد الأقصى ${MAX_FOLLOW_UPS} متابعة` })
  @ValidateNested({ each: true })
  @Type(() => FollowUpDto)
  followUps?: FollowUpDto[];
}

/** Every field optional; omitted fields are left unchanged. */
export class UpdateCustomerDto extends PartialType(CreateCustomerDto) {}

/** `GET /customers`: one page of the agency's customers, newest first. */
export class ListCustomersQueryDto extends PageQueryDto {
  /** Matches the Arabic or Latin name, phone, WhatsApp, email, passport or NIN (case-insensitive). */
  @IsOptional()
  @TrimToUndefined()
  @IsString({ message: MSG.string })
  @MaxLength(100, { message: MSG.tooLong(100) })
  search?: string;

  @OptionalChoice(CUSTOMER_TYPES) type?: string;
}
