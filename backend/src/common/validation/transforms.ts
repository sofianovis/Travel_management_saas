import { Transform } from 'class-transformer';

/**
 * Trims strings and turns blank strings into `undefined`.
 *
 * HTML forms send "" for untouched inputs. Without this, an empty password
 * field on "edit user" would overwrite the stored password, and an empty
 * optional field would pass `@IsOptional()` and then fail format checks.
 * Combine with `@IsOptional()` for optional fields.
 */
export const TrimToUndefined = () =>
  Transform(({ value }) => {
    if (typeof value !== 'string') return value;
    const trimmed = value.trim();
    return trimmed === '' ? undefined : trimmed;
  });

/**
 * Trims strings and turns blank strings into `null`, for nullable columns
 * where clearing a form input should clear the stored value.
 * Combine with `@IsOptional()` (which accepts null).
 */
export const TrimToNull = () =>
  Transform(({ value }) => {
    if (typeof value !== 'string') return value;
    const trimmed = value.trim();
    return trimmed === '' ? null : trimmed;
  });

/**
 * Turns "" and null into `undefined` WITHOUT trimming, for secrets such as
 * passwords where surrounding spaces are significant.
 */
export const EmptyToUndefined = () =>
  Transform(({ value }) => (value === '' || value === null ? undefined : value));

/** Trims and lower-cases strings (subdomains and other identifiers). */
export const TrimLower = () =>
  Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value));

/** Trims strings; leaves blank strings as "" so `@IsNotEmpty()` can reject them. */
export const Trim = () => Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));

/** Trims and upper-cases strings (airline and airport codes). */
export const TrimUpper = () =>
  Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value));
