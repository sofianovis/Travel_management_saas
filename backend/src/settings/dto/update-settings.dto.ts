import { Transform } from 'class-transformer';
import { ArrayUnique, IsArray, IsEmail, IsIn, IsInt, IsNumber, IsOptional, IsString, IsUrl, Length, Matches, Max, MaxLength, Min } from 'class-validator';
import { Trim, TrimToNull } from '../../common/validation/transforms.js';
import { PHONE_PATTERN, MSG } from '../../common/validation/rules.js';
import {
  Centimes,
  MAX_AMOUNT,
  OptionalChoice,
  OptionalDate,
  OptionalId,
  OptionalPhone,
  OptionalRequiredChoice,
  OptionalRib,
  OptionalText,
} from '../../common/validation/fields.js';
import { stack } from '../../common/validation/stack.js';
import { later, say, type Text } from '../../common/i18n/language.js';
import { OptionalTerms, UmrahTermsDto } from '../../umrah/dto/umrah-terms.dto.js';
import { CASH_RULES } from '../../shifts/till.js';
import { PILGRIM_DOCUMENTS } from '../../umrah/umrah-documents.js';
import { MAHRAM_RULES } from '../../umrah/umrah-mahram.js';
import { FOLLOW_UP_STEPS } from '../../umrah/umrah-steps.js';
import { CANCELLATION_BASES, CANCELLATION_CLAIMS } from '../../umrah/umrah-terms.js';

/** Categories of a travel agency licence (Ministry of Tourism). Same list as the DB CHECK and the page. */
export const LICENCE_CATEGORIES = ['A', 'B'] as const;

/** Bounds of the age under which a traveller is a child. Same as the DB CHECK; an infant is under 2. */
export const CHILD_AGE_LIMITS = { min: 3, max: 18 } as const;
const CHILD_AGE_MESSAGE = later(
  `سن الطفل يجب أن يكون بين ${CHILD_AGE_LIMITS.min} و ${CHILD_AGE_LIMITS.max} سنة`,
  `Âge limite d’un enfant : entre ${CHILD_AGE_LIMITS.min} et ${CHILD_AGE_LIMITS.max} ans`,
);

/** Optional web page: a full http(s) address, "" stored as null. */
const OptionalLink = (label: Text) =>
  stack(
    IsOptional(),
    TrimToNull(),
    IsUrl({ protocols: ['http', 'https'], require_protocol: true }, { message: () => say(
      `${label()} غير صالح (يجب أن يبدأ بـ https://)`,
      `${label()} non valide (il doit commencer par https://)`,
    ) }),
    MaxLength(300, { message: MSG.tooLong(300) }),
  );

/** Some of these values, or none; null leaves the list as it is. */
const OptionalSelection = (values: readonly string[], message: Text) =>
  stack(
    Transform(({ value }) => (value === null ? undefined : value)),
    IsOptional(),
    IsArray({ message }),
    ArrayUnique({ message }),
    IsIn(values, { each: true, message }),
  );

/**
 * Agency profile fields an agency admin may change. Everything is optional:
 * a field left out is unchanged, "" clears it.
 */
export class UpdateSettingsDto {
  @IsOptional()
  @Trim()
  @IsString({ message: MSG.string })
  @Length(2, 120, { message: later('اسم الوكالة يجب أن يكون بين 2 و 120 حرفاً', 'Nom de l’agence : entre 2 et 120 caractères') })
  agencyName?: string;

  @IsOptional()
  @TrimToNull()
  @Matches(PHONE_PATTERN, { message: later('رقم الهاتف غير صالح', 'Numéro de téléphone non valide') })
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
  @OptionalLink(later('رابط فيسبوك', 'Lien Facebook')) facebookUrl?: string | null;
  @OptionalLink(later('رابط إنستغرام', 'Lien Instagram')) instagramUrl?: string | null;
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

  /** Ministry of Tourism licence: printed in the header of every document (phase 1, piece 5). */
  @OptionalText(50) licenceNumber?: string | null;
  @OptionalChoice(LICENCE_CATEGORIES) licenceCategory?: string | null;
  @OptionalDate() licenceExpiry?: string | null;

  /** Professional insurance. Both expiry dates are reminded on the dashboard. */
  @OptionalText(120) insuranceCompany?: string | null;
  @OptionalText(50) insurancePolicy?: string | null;
  @OptionalDate() insuranceExpiry?: string | null;

  /** Uploaded first via POST /files (purpose agency_logo); "" or null removes it. */
  @OptionalId(later('الشعار غير صالح', 'Logo non valide'))
  logoFileId?: string | null;

  @IsOptional()
  @Trim()
  @Matches(/^[A-Z]{3}$/, { message: later('رمز العملة يجب أن يكون من 3 أحرف (مثل DZD)', 'Le code de la devise comporte 3 lettres (ex. DZD)') })
  currency?: string;

  // The page sends parseFloat(input): NaN arrives as null. A non-nullable
  // column cannot take null, so null/"" mean "leave unchanged".
  @IsOptional()
  @Transform(({ value }) => (value === '' || value === null ? undefined : Number(value)))
  @IsNumber({ allowNaN: false, allowInfinity: false }, { message: later('الهدف الشهري يجب أن يكون رقماً', 'Objectif mensuel : saisissez un nombre') })
  @Min(0, { message: later('الهدف الشهري لا يمكن أن يكون سالباً', 'Objectif mensuel : ne peut pas être négatif') })
  @Max(MAX_AMOUNT, { message: later('الهدف الشهري كبير جداً', 'Objectif mensuel : montant trop élevé') })
  @Centimes(later('الهدف الشهري', 'Objectif mensuel'))
  monthlyTarget?: number;
  /** Cash recorded while the person's till is not open: allowed with a warning, or refused. */
  @OptionalRequiredChoice(CASH_RULES) cashWithoutTill?: string;

  /** Umrah: a traveller younger than this on the return date is proposed as a child. */
  @IsOptional()
  @Transform(({ value }) => (value === '' || value === null ? undefined : typeof value === 'string' ? Number(value) : value))
  @IsInt({ message: CHILD_AGE_MESSAGE })
  @Min(CHILD_AGE_LIMITS.min, { message: CHILD_AGE_MESSAGE })
  @Max(CHILD_AGE_LIMITS.max, { message: CHILD_AGE_MESSAGE })
  childAgeLimit?: number;

  /** Umrah: the payment and cancellation terms a new programme starts with. Existing ones keep theirs. */
  @OptionalTerms() umrahTerms?: UmrahTermsDto | null;
  /** What a cancellation percentage is taken from, and who owes the part payments do not cover. */
  @OptionalRequiredChoice(CANCELLATION_BASES) cancellationBase?: string;
  @OptionalRequiredChoice(CANCELLATION_CLAIMS) cancellationClaim?: string;
  /** Umrah: who staff are warned about when no mahram is chosen. */
  @OptionalRequiredChoice(MAHRAM_RULES) mahramRule?: string;
  /** Umrah: what a pilgrim's file must hold; an empty list follows nothing. */
  @OptionalSelection(PILGRIM_DOCUMENTS, later('قائمة الوثائق غير صالحة', 'Liste de documents non valide')) pilgrimDocuments?: string[];
  /** Umrah: the steps followed for each pilgrim; an empty list follows none. */
  @OptionalSelection(FOLLOW_UP_STEPS, later('قائمة خطوات المتابعة غير صالحة', 'Liste d’étapes non valide')) followUpSteps?: string[];
}
