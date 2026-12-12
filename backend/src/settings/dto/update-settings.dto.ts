import { Transform } from 'class-transformer';
import { IsNumber, IsOptional, IsString, Length, Matches, MaxLength, Min } from 'class-validator';
import { Trim, TrimToNull } from '../../common/validation/transforms.js';
import { PHONE_PATTERN, MSG } from '../../common/validation/rules.js';

/** An http(s) URL, or an inline PNG/JPEG/WebP/GIF image. SVG is refused (it can carry scripts). */
const LOGO_PATTERN = /^(https?:\/\/\S+|data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+)$/;

/**
 * Agency profile fields an agency admin may change.
 *
 * Only columns that exist on `AgencySettings` are accepted. The settings
 * page also sends email, bank, tax, social and policy fields; those have no
 * columns yet, so they are dropped until the schema adds them.
 */
export class UpdateSettingsDto {
  @IsOptional()
  @Trim()
  @IsString({ message: MSG.string })
  @Length(2, 120, { message: 'اسم الوكالة يجب أن يكون بين 2 و 120 حرفاً' })
  agencyName?: string;

  @IsOptional()
  @TrimToNull()
  @Matches(PHONE_PATTERN, { message: 'رقم الهاتف غير صالح' })
  phone?: string | null;

  @IsOptional()
  @TrimToNull()
  @IsString({ message: MSG.string })
  @MaxLength(300, { message: MSG.tooLong(300) })
  address?: string | null;

  // Algerian company identifiers (RC, NIF, NIS, NAI): free text for now,
  // their exact formats are validated once confirmed with the business.
  @IsOptional()
  @TrimToNull()
  @IsString({ message: MSG.string })
  @MaxLength(50, { message: MSG.tooLong(50) })
  rc?: string | null;

  @IsOptional()
  @TrimToNull()
  @IsString({ message: MSG.string })
  @MaxLength(50, { message: MSG.tooLong(50) })
  nif?: string | null;

  @IsOptional()
  @TrimToNull()
  @IsString({ message: MSG.string })
  @MaxLength(50, { message: MSG.tooLong(50) })
  nis?: string | null;

  @IsOptional()
  @TrimToNull()
  @IsString({ message: MSG.string })
  @MaxLength(50, { message: MSG.tooLong(50) })
  nai?: string | null;

  // TODO(roadmap step 7): store logos as uploaded files, not data URLs.
  @IsOptional()
  @TrimToNull()
  @Matches(LOGO_PATTERN, { message: 'الشعار يجب أن يكون رابطاً أو صورة PNG/JPEG/WebP/GIF' })
  @MaxLength(1_000_000, { message: 'حجم الشعار كبير جداً' })
  logoUrl?: string | null;

  @IsOptional()
  @Trim()
  @Matches(/^[A-Z]{3}$/, { message: 'رمز العملة يجب أن يكون من 3 أحرف (مثل DZD)' })
  currency?: string;

  // The page sends parseFloat(input): NaN arrives as null. A non-nullable
  // column cannot take null, so null/"" mean "leave unchanged".
  @IsOptional()
  @Transform(({ value }) => (value === '' || value === null ? undefined : Number(value)))
  @IsNumber({ allowNaN: false, allowInfinity: false }, { message: 'الهدف الشهري يجب أن يكون رقماً' })
  @Min(0, { message: 'الهدف الشهري لا يمكن أن يكون سالباً' })
  monthlyTarget?: number;
}
