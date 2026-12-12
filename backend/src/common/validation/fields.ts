import { Transform } from 'class-transformer';
import { IsIn, IsNumber, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min } from 'class-validator';
import { stack } from './stack.js';
import { TrimToNull } from './transforms.js';
import { DATE_ONLY_PATTERN, MSG, PHONE_PATTERN } from './rules.js';

/**
 * Reusable field decorators for DTOs. Each one is the complete rule set for
 * a kind of field, so every module validates (and words errors) the same way.
 */

/** Largest money amount accepted (10 billion DZD), a sanity bound against typos. */
export const MAX_AMOUNT = 10_000_000_000;

/** Optional nullable text column: trimmed, "" stored as null, bounded length. */
export const OptionalText = (max: number) =>
  stack(IsOptional(), TrimToNull(), IsString({ message: MSG.string }), MaxLength(max, { message: MSG.tooLong(max) }));

/** Optional `YYYY-MM-DD` date stored as text (becomes a real date column later). */
export const OptionalDate = () => stack(IsOptional(), TrimToNull(), Matches(DATE_ONLY_PATTERN, { message: MSG.date }));

/** Optional phone number, "" stored as null. */
export const OptionalPhone = () => stack(IsOptional(), TrimToNull(), Matches(PHONE_PATTERN, { message: MSG.phone }));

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
export const OptionalId = (message: string) => stack(IsOptional(), TrimToNull(), IsUUID('all', { message }));

/**
 * Required money amount. Accepts numbers or numeric strings (form inputs).
 * `positive: true` refuses 0 (a transaction amount); otherwise 0 is allowed
 * (an opening or counted cash balance).
 */
export const RequiredAmount = (label: string, { positive = false } = {}) =>
  stack(
    Transform(({ value }) => (typeof value === 'string' && value.trim() !== '' ? Number(value) : value)),
    IsNumber({ allowNaN: false, allowInfinity: false }, { message: `${label} مطلوب ويجب أن يكون رقماً` }),
    positive
      ? Min(0.01, { message: `${label} يجب أن يكون أكبر من صفر` })
      : Min(0, { message: `${label} لا يمكن أن يكون سالباً` }),
    Max(MAX_AMOUNT, { message: `${label} كبير جداً` }),
  );

/**
 * Optional money amount for a non-nullable numeric column.
 * Accepts numbers or numeric strings; "" and null mean "leave unchanged".
 */
export const OptionalAmount = (label: string) =>
  stack(
    IsOptional(),
    Transform(({ value }) => (value === '' || value === null ? undefined : typeof value === 'string' ? Number(value) : value)),
    IsNumber({ allowNaN: false, allowInfinity: false }, { message: `${label} يجب أن يكون رقماً` }),
    Min(0, { message: `${label} لا يمكن أن يكون سالباً` }),
    Max(MAX_AMOUNT, { message: `${label} كبير جداً` }),
  );
