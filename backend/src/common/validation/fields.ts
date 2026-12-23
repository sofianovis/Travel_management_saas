import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateBy,
} from 'class-validator';
import { stack } from './stack.js';
import { TrimToNull } from './transforms.js';
import { MSG, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, PHONE_PATTERN } from './rules.js';
import { businessDate, isCalendarDate } from '../dates.js';
import { later, say, type Text } from '../i18n/language.js';

/**
 * Reusable field decorators for DTOs. Each one is the complete rule set for
 * a kind of field, so every module validates (and words errors) the same way.
 */

/** Largest money amount accepted (10 billion DZD), a sanity bound against typos. */
export const MAX_AMOUNT = 10_000_000_000;

/**
 * At most two decimals (centimes): money columns are numeric(14,2), and the
 * database would otherwise round 10.005 silently. Non-numbers are left to
 * IsNumber so the user sees one message.
 */
export const Centimes = (label: Text) =>
  ValidateBy({
    name: 'centimes',
    validator: {
      validate: (value: unknown) => typeof value !== 'number' || Math.abs(value * 100 - Math.round(value * 100)) < 1e-6,
      defaultMessage: () => say(`${label()} يقبل رقمين بعد الفاصلة على الأكثر`, `${label()} : deux chiffres après la virgule au maximum`),
    },
  });

/** Optional nullable text column: trimmed, "" stored as null, bounded length. */
export const OptionalText = (max: number) =>
  stack(IsOptional(), TrimToNull(), IsString({ message: MSG.string }), MaxLength(max, { message: MSG.tooLong(max) }));

/**
 * Optional list of short texts, one per line in the form: trimmed, blank lines
 * dropped. null empties the list.
 */
export const OptionalLines = ({ lines, length }: { lines: number; length: number }) =>
  stack(
    IsOptional(),
    Transform(({ value }) => {
      if (value === null) return [];
      if (!Array.isArray(value)) return value;
      return value.map((line) => (typeof line === 'string' ? line.trim() : line)).filter((line) => line !== '');
    }),
    IsArray({ message: later('القائمة غير صالحة', 'Liste non valide') }),
    ArrayMaxSize(lines, { message: later(`لا يمكن إدخال أكثر من ${lines} سطراً`, `Pas plus de ${lines} lignes`) }),
    IsString({ each: true, message: MSG.string }),
    MaxLength(length, { each: true, message: later(`السطر طويل جداً (الحد الأقصى ${length} حرف)`, `Ligne trop longue (${length} caractères au maximum)`) }),
  );

/**
 * Optional whole number between two limits. Accepts numeric strings (form
 * inputs). "" clears a nullable column; with `required` (a column that always
 * has a value) "" and null mean "leave unchanged / use the default".
 */
export const OptionalWhole = ({ min, max }: { min: number; max: number }, message: Text, { required = false } = {}) =>
  stack(
    IsOptional(),
    Transform(({ value }) => {
      if (value === null || (typeof value === 'string' && value.trim() === '')) return required ? undefined : null;
      return typeof value === 'string' ? Number(value) : value;
    }),
    IsInt({ message }),
    Min(min, { message }),
    Max(max, { message }),
  );

/** Time of day as sent by `<input type="time">` (HH:MM, 24 h). Same pattern as the DB CHECK. */
export const TIME_OF_DAY_PATTERN = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;

/** Optional time of day; "" stored as null. */
export const OptionalTime = () =>
  stack(IsOptional(), TrimToNull(), Matches(TIME_OF_DAY_PATTERN, { message: later(
    'الوقت غير صالح (الصيغة المطلوبة HH:MM)',
    'Heure non valide (format attendu : HH:MM)',
  ) }));

/** A real calendar day as `YYYY-MM-DD` (stored in a DATE column; 2026-02-31 is refused). */
export const CalendarDate = () =>
  ValidateBy({ name: 'calendarDate', validator: { validate: isCalendarDate, defaultMessage: MSG.date } });

/** Optional calendar date; "" stored as null. */
export const OptionalDate = () => stack(IsOptional(), TrimToNull(), CalendarDate());

/** Optional calendar date of something that already happened: today at the latest, in Algeria. "" stored as null. */
export const OptionalPastDate = (label: Text) =>
  stack(
    OptionalDate(),
    ValidateBy({
      name: 'pastDate',
      validator: {
        // A text that is not a date is left to CalendarDate, so the user sees one message.
        validate: (value: unknown) => !isCalendarDate(value) || (value as string) <= businessDate(),
        defaultMessage: () => say(`${label()} لا يمكن أن يكون في المستقبل`, `${label()} : cette date est dans le futur`),
      },
    }),
  );

/** Optional yes or no for a NON-nullable column: null means "leave unchanged / use the default". */
export const OptionalFlag = () =>
  stack(
    IsOptional(),
    Transform(({ value }) => (value === null ? undefined : value)),
    IsBoolean({ message: MSG.invalidChoice }),
  );

/**
 * Passport and national (NIN) numbers are stored in one clean form, so the same
 * document cannot be entered twice behind spaces, dashes, lower case or
 * Arabic-Indic digits (phase 1, piece 2). Same pattern as the database CHECKs
 * `Customer_passport_check` and `Customer_nin_check`.
 */
export const DOCUMENT_NUMBER_PATTERN = /^[A-Z0-9]+$/;

/** What people type between the groups of a number: spaces of any kind, dashes, dots, slashes, underscores. */
const DOCUMENT_SEPARATORS = /[\s\u2010-\u2015./_-]/g;

/**
 * "ab 12-34", "Ab.1234" and "AB١٢٣٤" all become "AB1234"; a blank value becomes
 * null. Any other character is kept, so the pattern refuses it instead of the
 * number silently changing. The migration `20261225000000_unique_customer_documents`
 * cleaned the stored numbers the same way.
 */
export function normalizeDocumentNumber(value: string): string | null {
  const clean = value
    .normalize('NFKC') // full-width letters and digits become plain ones
    .replace(/[\u0660-\u0669]/g, (digit) => String(digit.charCodeAt(0) - 0x0660)) // Arabic-Indic
    .replace(/[\u06f0-\u06f9]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0)) // Eastern Arabic-Indic
    .replace(DOCUMENT_SEPARATORS, '')
    .toUpperCase();
  return clean === '' ? null : clean;
}

/** Optional passport or national number, stored in its clean form; "" stored as null. */
export const OptionalDocumentNumber = (label: Text, max: number) =>
  stack(
    IsOptional(),
    Transform(({ value }) => (typeof value === 'string' ? normalizeDocumentNumber(value) : value)),
    IsString({ message: MSG.string }),
    MaxLength(max, { message: MSG.tooLong(max) }),
    Matches(DOCUMENT_NUMBER_PATTERN, {
      message: () => say(`${label()} يقبل الحروف اللاتينية والأرقام فقط`, `${label()} : lettres latines et chiffres uniquement`),
    }),
  );

/** Optional phone number, "" stored as null. */
export const OptionalPhone = () => stack(IsOptional(), TrimToNull(), Matches(PHONE_PATTERN, { message: MSG.phone }));

/** An Algerian bank (RIB) or postal (RIP) account number: 20 digits. Same pattern as the DB CHECK. */
export const RIB_PATTERN = /^[0-9]{20}$/;

/** Optional account number; spaces and dashes typed between the groups are dropped, "" is stored as null. */
export const OptionalRib = () =>
  stack(
    IsOptional(),
    Transform(({ value }) => (typeof value === 'string' ? value.replace(/[\s-]/g, '') || null : value)),
    Matches(RIB_PATTERN, { message: later('رقم الحساب (RIB / RIP) يتكون من 20 رقماً', 'Le numéro de compte (RIB / RIP) comporte 20 chiffres') }),
  );

/** A password being set: the length policy. Never trimmed, spaces count. */
export const NewPassword = () =>
  stack(
    IsNotEmpty({ message: later('كلمة المرور مطلوبة', 'Le mot de passe est obligatoire') }),
    IsString({ message: MSG.string }),
    MinLength(PASSWORD_MIN_LENGTH, { message: later(
      `كلمة المرور يجب أن تتكون من ${PASSWORD_MIN_LENGTH} أحرف على الأقل`,
      `Le mot de passe doit comporter au moins ${PASSWORD_MIN_LENGTH} caractères`,
    ) }),
    MaxLength(PASSWORD_MAX_LENGTH, { message: MSG.tooLong(PASSWORD_MAX_LENGTH) }),
  );

/** Optional value from a fixed list, "" stored as null (nullable columns). */
export const OptionalChoice = (values: readonly string[]) =>
  stack(IsOptional(), TrimToNull(), IsIn(values, { message: MSG.invalidChoice }));

/**
 * Optional value from a fixed list for a NON-nullable column:
 * "" and null mean "leave unchanged / use the default".
 */
export const OptionalRequiredChoice = (values: readonly string[]) =>
  stack(
    IsOptional(),
    Transform(({ value }) => (value === '' || value === null ? undefined : value)),
    IsIn(values, { message: MSG.invalidChoice }),
  );

/** Optional reference to another record by UUID, "" stored as null. */
export const OptionalId = (message: Text) => stack(IsOptional(), TrimToNull(), IsUUID('all', { message }));

/**
 * Required money amount. Accepts numbers or numeric strings (form inputs).
 * `positive: true` refuses 0 (a transaction amount); otherwise 0 is allowed
 * (an opening or counted cash balance).
 */
export const RequiredAmount = (label: Text, { positive = false } = {}) =>
  stack(
    Transform(({ value }) => (typeof value === 'string' && value.trim() !== '' ? Number(value) : value)),
    IsNumber({ allowNaN: false, allowInfinity: false }, { message: () => say(
      `${label()} مطلوب ويجب أن يكون رقماً`,
      `${label()} : saisissez un nombre`,
    ) }),
    positive
      ? Min(0.01, { message: () => say(`${label()} يجب أن يكون أكبر من صفر`, `${label()} : doit être supérieur à zéro`) })
      : Min(0, { message: () => say(`${label()} لا يمكن أن يكون سالباً`, `${label()} : ne peut pas être négatif`) }),
    Max(MAX_AMOUNT, { message: () => say(`${label()} كبير جداً`, `${label()} : montant trop élevé`) }),
    Centimes(label),
  );

/**
 * Optional money amount for a non-nullable numeric column.
 * Accepts numbers or numeric strings; "" and null mean "leave unchanged".
 */
export const OptionalAmount = (label: Text) =>
  stack(
    IsOptional(),
    Transform(({ value }) => (value === '' || value === null ? undefined : typeof value === 'string' ? Number(value) : value)),
    IsNumber({ allowNaN: false, allowInfinity: false }, { message: () => say(`${label()} يجب أن يكون رقماً`, `${label()} : saisissez un nombre`) }),
    Min(0, { message: () => say(`${label()} لا يمكن أن يكون سالباً`, `${label()} : ne peut pas être négatif`) }),
    Max(MAX_AMOUNT, { message: () => say(`${label()} كبير جداً`, `${label()} : montant trop élevé`) }),
    Centimes(label),
  );
