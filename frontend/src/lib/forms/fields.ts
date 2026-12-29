import { z } from "zod";
import { businessToday } from "../format";
import { tr } from "../i18n/browser";
import { isUsableDay, UNFINISHED_DATE } from "./typed";
import { DATE_ONLY_PATTERN, EMAIL_MAX_LENGTH, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, PHONE_PATTERN } from "./rules";

/**
 * Reusable zod fields, matching the API's rules. Page schemas are built from
 * these so the same field is checked the same way everywhere.
 *
 * Messages are functions: they are written when a check fails, in the
 * language of the page, while the schemas themselves are built only once.
 */

/** A field's name in messages; a function when it is translated. */
export type FieldLabel = string | (() => string);

const text = (label: FieldLabel) => (typeof label === "function" ? label() : label);
const tooLong = (max: number) => ({ error: () => tr("validation.tooLong", { max: String(max) }) });

/** Trimmed text that must not be empty. */
export function requiredText(label: FieldLabel, { min = 1, max }: { min?: number; max: number }) {
  const length = {
    error: () =>
      min > 1
        ? tr("validation.lengthBetween", { label: text(label), min: String(min), max: String(max) })
        : tr("validation.required", { label: text(label) }),
  };
  return z
    .string()
    .trim()
    .min(min, length)
    .max(max, min > 1 ? length : tooLong(max));
}

/** Trimmed email address. */
export const email = z
  .string()
  .trim()
  .min(1, { error: () => tr("validation.emailRequired") })
  .max(EMAIL_MAX_LENGTH, tooLong(EMAIL_MAX_LENGTH))
  .pipe(z.email({ error: () => tr("validation.emailInvalid") }));

/** Password typed at sign-in: no strength rule, since older accounts may predate it. */
export const currentPassword = z
  .string()
  .min(1, { error: () => tr("validation.passwordRequired") })
  .max(PASSWORD_MAX_LENGTH, tooLong(PASSWORD_MAX_LENGTH));

/** A password being set: the API's length policy. Never trimmed. */
export const newPassword = z
  .string()
  .min(1, { error: () => tr("validation.passwordRequired") })
  .min(PASSWORD_MIN_LENGTH, { error: () => tr("validation.passwordTooShort", { min: String(PASSWORD_MIN_LENGTH) }) })
  .max(PASSWORD_MAX_LENGTH, tooLong(PASSWORD_MAX_LENGTH));

/** Optional trimmed text; "" means "no value" (the API stores null). */
export const optionalText = (max: number) => z.string().trim().max(max, tooLong(max));

/** Optional phone number. */
export const optionalPhone = z
  .string()
  .trim()
  .refine((value) => value === "" || PHONE_PATTERN.test(value), { error: () => tr("validation.phoneInvalid") });

/** Optional email address. */
export const optionalEmail = z
  .string()
  .trim()
  .max(EMAIL_MAX_LENGTH, tooLong(EMAIL_MAX_LENGTH))
  .refine((value) => value === "" || z.email().safeParse(value).success, { error: () => tr("validation.emailInvalid") });

/** Optional calendar date from DateInput (YYYY-MM-DD), from 1900 to 2100 like the API. */
export const optionalDate = z
  .string()
  .refine((value) => value === "" || (DATE_ONLY_PATTERN.test(value) && value !== UNFINISHED_DATE), {
    error: () => tr("validation.dateInvalid"),
    abort: true,
  })
  .refine((value) => value === "" || isUsableDay(value), { error: () => tr("validation.dateYears"), abort: true });

/** The same, for something that already happened: today at the latest. */
export const optionalPastDate = optionalDate.refine((value) => value <= businessToday(), { error: () => tr("validation.dateFuture") });

/** A whole number between two limits, kept as text until it is sent; "" when `optional`. */
export const wholeText = ({ min, max }: { min: number; max: number }, error: () => string, { optional = false } = {}) =>
  z
    .string()
    .trim()
    .refine((value) => (value === "" ? optional : /^\d+$/.test(value) && Number(value) >= min && Number(value) <= max), { error });

/** Largest money amount the API accepts. */
const MAX_AMOUNT = 10_000_000_000;

/**
 * Money typed in a form (AmountInput), kept as text until it is sent ("" when `optional`).
 * Same limits as the API: not negative, at most two decimals.
 */
export const amountText = (label: FieldLabel, { optional = false, positive = false } = {}) =>
  z
    .string()
    .trim()
    .refine((value) => value !== "" || optional, { error: () => tr("validation.required", { label: text(label) }) })
    .refine((value) => value === "" || /^-?(\d+\.?\d*|\.\d+)$/.test(value), { error: () => tr("validation.notNumber", { label: text(label) }) })
    .refine((value) => !(Number(value) < 0), { error: () => tr("validation.negative", { label: text(label) }) })
    .refine((value) => value === "" || !positive || Number(value) !== 0, { error: () => tr("validation.notPositive", { label: text(label) }) })
    .refine((value) => !(Number(value) > MAX_AMOUNT), { error: () => tr("validation.tooLarge", { label: text(label) }) })
    .refine((value) => !/\.\d{3,}$/.test(value), { error: () => tr("validation.twoDecimals", { label: text(label) }) });
