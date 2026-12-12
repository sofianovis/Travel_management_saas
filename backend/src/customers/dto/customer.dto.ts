import { PartialType } from '@nestjs/mapped-types';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { Trim, TrimToNull } from '../../common/validation/transforms.js';
import { stack } from '../../common/validation/stack.js';
import { DATE_ONLY_PATTERN, IMAGE_DATA_URL_PATTERN, MSG, PHONE_PATTERN } from '../../common/validation/rules.js';

/**
 * Allowed values, matching the customers page selects. They stay plain
 * strings until the data-model step turns them into enums.
 * 'عادي' is the legacy schema default, kept so old rows can still be edited.
 */
export const CUSTOMER_TYPES = ['Regular', 'VIP', 'Corporate', 'عادي'] as const;
export const GENDERS = ['ذكر', 'أنثى'] as const;
export const BLOOD_TYPES = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'] as const;

/** ~375 KB of base64. Images are resized in the browser to well under this. */
const MAX_IMAGE_LENGTH = 500_000;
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

/** Optional nullable text column: trimmed, "" stored as null, bounded length. */
const OptionalText = (max: number) =>
  stack(IsOptional(), TrimToNull(), IsString({ message: MSG.string }), MaxLength(max, { message: MSG.tooLong(max) }));

/** Optional `YYYY-MM-DD` date stored as text (becomes a real date column later). */
const OptionalDate = () => stack(IsOptional(), TrimToNull(), Matches(DATE_ONLY_PATTERN, { message: MSG.date }));

/** Optional inline image (data URL), "" stored as null. */
const OptionalImage = () =>
  stack(
    IsOptional(),
    TrimToNull(),
    MaxLength(MAX_IMAGE_LENGTH, { message: MSG.imageTooLarge }),
    Matches(IMAGE_DATA_URL_PATTERN, { message: MSG.image }),
  );

/** Optional value from a fixed list, "" stored as null. */
const OptionalChoice = (values: readonly string[]) =>
  stack(IsOptional(), TrimToNull(), IsIn(values, { message: MSG.invalidChoice }));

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
  @IsOptional()
  @TrimToNull()
  @Matches(PHONE_PATTERN, { message: MSG.phone })
  phone?: string | null;

  @IsOptional()
  @TrimToNull()
  @Matches(PHONE_PATTERN, { message: MSG.phone })
  whatsapp?: string | null;

  @IsOptional()
  @TrimToNull()
  @IsEmail({}, { message: MSG.email })
  @MaxLength(254, { message: MSG.tooLong(254) })
  email?: string | null;

  // ---- Classification ----------------------------------------------------
  /** Non-nullable column: blank means "keep the current / default value". */
  @IsOptional()
  @Transform(({ value }) => (value === '' || value === null ? undefined : value))
  @IsIn(CUSTOMER_TYPES, { message: MSG.invalidChoice })
  type?: string;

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

  // ---- Media (TODO roadmap step 7: move to authenticated file storage) ----
  @OptionalText(255) passportImageName?: string | null;
  @OptionalText(255) personalPhotoName?: string | null;
  @OptionalImage() personalPhotoData?: string | null;
  @OptionalImage() passportImageData?: string | null;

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
