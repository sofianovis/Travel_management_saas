import { Transform } from 'class-transformer';
import { IsEmail, IsNumber, IsOptional, IsString, IsUrl, Length, Matches, Max, MaxLength, Min } from 'class-validator';
import { Trim, TrimToNull } from '../../common/validation/transforms.js';
import { PHONE_PATTERN, MSG } from '../../common/validation/rules.js';
import { Centimes, MAX_AMOUNT, OptionalId, OptionalPhone, OptionalRib, OptionalText } from '../../common/validation/fields.js';
import { stack } from '../../common/validation/stack.js';

/** Optional web page: a full http(s) address, "" stored as null. */
const OptionalLink = (label: string) =>
  stack(
    IsOptional(),
    TrimToNull(),
    IsUrl({ protocols: ['http', 'https'], require_protocol: true }, { message: `${label} غير صالح (يجب أن يبدأ بـ https://)` }),
    MaxLength(300, { message: MSG.tooLong(300) }),
  );

/**
 * Agency profile fields an agency admin may change. Everything is optional:
 * a field left out is unchanged, "" clears it.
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

  @IsOptional()
  @TrimToNull()
  @IsEmail({}, { message: MSG.email })
  @MaxLength(254, { message: MSG.tooLong(254) })
  email?: string | null;

  @OptionalPhone() whatsapp?: string | null;
  @OptionalLink('رابط فيسبوك') facebookUrl?: string | null;
  @OptionalLink('رابط إنستغرام') instagramUrl?: string | null;
  @OptionalText(200) workingHours?: string | null;

  /** Printed on receipts that still have money due. */
  @OptionalText(120) bankName?: string | null;
  @OptionalRib() rib?: string | null;

  /** Printed under booking receipts and Umrah contracts; line breaks are kept. */
  @OptionalText(3000) bookingTerms?: string | null;
  @OptionalText(3000) cancellationPolicy?: string | null;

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
