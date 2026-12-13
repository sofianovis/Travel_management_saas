import { Transform } from 'class-transformer';
import { IsNumber, IsOptional, IsString, Length, Matches, Max, MaxLength, Min } from 'class-validator';
import { Trim, TrimToNull } from '../../common/validation/transforms.js';
import { PHONE_PATTERN, MSG } from '../../common/validation/rules.js';
import { Centimes, MAX_AMOUNT, OptionalId } from '../../common/validation/fields.js';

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

  /** Uploaded first via POST /files (purpose agency_logo); "" or null removes it. */
  @OptionalId('الشعار غير صالح')
  logoFileId?: string | null;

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
  @Max(MAX_AMOUNT, { message: 'الهدف الشهري كبير جداً' })
  @Centimes('الهدف الشهري')
  monthlyTarget?: number;
}
