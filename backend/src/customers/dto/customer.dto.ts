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
  OptionalDocumentNumber,
  OptionalFlag,
  OptionalId,
  OptionalPastDate,
  OptionalPhone,
  OptionalRequiredChoice,
  OptionalText,
} from '../../common/validation/fields.js';
import { later } from '../../common/i18n/language.js';
import { OptionalBase, type Base } from '../../common/saving/record-edits.js';

/**
 * Allowed values. Stored as English keys (the page shows Arabic labels) and
 * guarded by a database CHECK that must list exactly these values
 * (prisma/MIGRATIONS.md; db-guards.spec.ts). The legacy 'عادي' type and the
 * Arabic genders were rewritten by the step 14 migration.
 */
export const CUSTOMER_TYPES = ['Regular', 'VIP', 'Corporate'] as const;
export const GENDERS = ['male', 'female'] as const;
export const BLOOD_TYPES = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'] as const;
/** Kinds of meningitis vaccine: Saudi Arabia accepts the first for 5 years, the second for 3. */
export const MENINGITIS_TYPES = ['conjugate', 'polysaccharide'] as const;

export const MAX_TAGS = 20;

/** Names of the two document numbers in messages; also used by the duplicate refusal. */
export const PASSPORT_LABEL = later('رقم الجواز', 'Le numéro de passeport');
export const NIN_LABEL = later('رقم التعريف الوطني', 'Le NIN');
export const MAX_FOLLOW_UPS = 200;

/** A follow-up note on a customer (stored in the `followUps` JSON column). */
export class FollowUpDto {
  @IsNotEmpty({ message: later('معرّف المتابعة مطلوب', 'L’identifiant de la note est obligatoire') })
  @IsString({ message: MSG.string })
  @MaxLength(50, { message: MSG.tooLong(50) })
  id: string;

  @Trim()
  @IsNotEmpty({ message: later('نص المتابعة مطلوب', 'Le texte de la note est obligatoire') })
  @IsString({ message: MSG.string })
  @MaxLength(1000, { message: MSG.tooLong(1000) })
  text: string;

  @IsISO8601({}, { message: MSG.date })
  date: string;

  @IsBoolean({ message: later('حالة المتابعة غير صالحة', 'État de la note non valide') })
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
  @Length(2, 200, { message: later('اسم العميل مطلوب (بين 2 و 200 حرف)', 'Nom du client : entre 2 et 200 caractères') })
  name: string;

  @OptionalText(200) nameLatin?: string | null;
  @OptionalText(100) firstName?: string | null;
  @OptionalText(100) lastName?: string | null;
  @OptionalText(100) firstNameLatin?: string | null;
  @OptionalText(100) lastNameLatin?: string | null;

  // ---- Family names and work, asked for on Umrah files -------------------
  @OptionalText(100) fatherName?: string | null;
  @OptionalText(100) fatherNameLatin?: string | null;
  @OptionalText(100) grandfatherName?: string | null;
  @OptionalText(100) grandfatherNameLatin?: string | null;
  @OptionalText(100) profession?: string | null;

  // ---- Contacts ----------------------------------------------------------
  @OptionalPhone() phone?: string | null;
  @OptionalPhone() whatsapp?: string | null;

  @IsOptional()
  @TrimToNull()
  @IsEmail({}, { message: MSG.email })
  @MaxLength(254, { message: MSG.tooLong(254) })
  email?: string | null;

  /** A relative to call about this person during a trip. */
  @OptionalText(200) contactName?: string | null;
  @OptionalPhone() contactPhone?: string | null;

  // ---- Classification ----------------------------------------------------
  /** Non-nullable column: blank means "keep the current / default value". */
  @OptionalRequiredChoice(CUSTOMER_TYPES) type?: string;

  @IsOptional()
  @Transform(({ value }) => (value === null ? undefined : value))
  @IsArray({ message: later('الوسوم يجب أن تكون قائمة', 'Les étiquettes doivent former une liste') })
  @ArrayMaxSize(MAX_TAGS, { message: later(`الحد الأقصى ${MAX_TAGS} وسماً`, `${MAX_TAGS} étiquettes au maximum`) })
  @IsString({ each: true, message: MSG.string })
  @MaxLength(50, { each: true, message: MSG.tooLong(50) })
  tags?: string[];

  // ---- Demographics ------------------------------------------------------
  @OptionalChoice(GENDERS) gender?: string | null;
  @OptionalText(300) address?: string | null;
  @OptionalText(100) commune?: string | null;
  @OptionalText(100) wilaya?: string | null;
  @OptionalChoice(BLOOD_TYPES) bloodType?: string | null;
  @OptionalText(50) nationality?: string | null;
  @OptionalPastDate(later('تاريخ الميلاد', 'Date de naissance')) dateOfBirth?: string | null;
  @OptionalText(100) placeOfBirth?: string | null;
  /**
   * National identification number, stored without spaces or dashes; one
   * customer per number in an agency. Its length is not checked: pending
   * business confirmation.
   */
  @OptionalDocumentNumber(NIN_LABEL, 30) nin?: string | null;

  // ---- Passport ----------------------------------------------------------
  /** Stored without spaces or dashes, in capitals; one customer per passport in an agency. */
  @OptionalDocumentNumber(PASSPORT_LABEL, 30) passport?: string | null;
  @OptionalDate() passportIssue?: string | null;
  @OptionalDate() passportExpiry?: string | null;
  /** A new passport was asked for. */
  @OptionalFlag() passportRenewing?: boolean;
  /** When the new one should be there; kept only while `passportRenewing`. */
  @OptionalDate() passportExpected?: string | null;

  // ---- Mahram (required companion for some Hajj/Umrah pilgrims) -----------
  @OptionalText(200) mahramName?: string | null;
  @OptionalText(50) mahramRelation?: string | null;

  // ---- Health & notes ----------------------------------------------------
  /** Vaccine against meningitis (ACWY). */
  @OptionalPastDate(later('تاريخ التلقيح', 'Date du vaccin')) meningitisDate?: string | null;
  /** Null when the certificate does not say. */
  @OptionalChoice(MENINGITIS_TYPES) meningitisType?: string | null;
  @OptionalText(2000) healthIssues?: string | null;
  @OptionalText(5000) notes?: string | null;

  // ---- Family ------------------------------------------------------------
  @OptionalText(50) familyId?: string | null;
  @OptionalText(50) familyRelation?: string | null;

  // ---- Files (uploaded first via POST /files; "" or null removes) ------
  @OptionalId(later('الصورة الشخصية غير صالحة', 'Photo d’identité non valide')) photoFileId?: string | null;
  @OptionalId(later('صورة الجواز غير صالحة', 'Image du passeport non valide')) passportFileId?: string | null;
  @OptionalId(later('شهادة التلقيح غير صالحة', 'Certificat de vaccination non valide')) meningitisFileId?: string | null;

  // ---- Follow-ups --------------------------------------------------------
  @IsOptional()
  @IsArray({ message: later('المتابعات يجب أن تكون قائمة', 'Les notes doivent former une liste') })
  @ArrayMaxSize(MAX_FOLLOW_UPS, { message: later(`الحد الأقصى ${MAX_FOLLOW_UPS} متابعة`, `${MAX_FOLLOW_UPS} notes au maximum`) })
  @ValidateNested({ each: true })
  @Type(() => FollowUpDto)
  followUps?: FollowUpDto[];
}

/** Every field optional; omitted fields are left unchanged. */
export class UpdateCustomerDto extends PartialType(CreateCustomerDto) {
  /** What the fields sent held when the page read them (docs/SAVING.md). */
  @OptionalBase() base?: Base;
}

/** `GET /customers`: one page of the agency's customers, newest first. */
export class ListCustomersQueryDto extends PageQueryDto {
  /** Matches the Arabic or Latin name, phone, WhatsApp, email, passport or NIN (case-insensitive). */
  @IsOptional()
  @TrimToUndefined()
  @IsString({ message: MSG.string })
  @MaxLength(100, { message: MSG.tooLong(100) })
  search?: string;

  @OptionalChoice(CUSTOMER_TYPES) type?: string;
  /** Only those whose passport ends soon, the first to end on top: the ones the page counts. */
  @OptionalRequiredChoice(['ending']) passport?: 'ending';
}

/**
 * `GET /customers/match`: which customer already holds this passport or
 * national number, checked by the form while typing. Same cleaning as on save.
 * With a name: also who looks like the same person (same-person.ts).
 */
export class CustomerMatchQueryDto {
  @OptionalDocumentNumber(PASSPORT_LABEL, 30) passport?: string | null;
  @OptionalDocumentNumber(NIN_LABEL, 30) nin?: string | null;
  @OptionalText(200) name?: string | null;
  @OptionalText(200) nameLatin?: string | null;
  @OptionalText(50) phone?: string | null;
  @OptionalDate() dateOfBirth?: string | null;
  /** The customer being edited, who may keep their own numbers. */
  @OptionalId(later('معرّف العميل غير صالح', 'Identifiant du client non valide')) except?: string | null;
}
