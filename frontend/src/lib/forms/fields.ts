import { z } from "zod";
import { DATE_ONLY_PATTERN, EMAIL_MAX_LENGTH, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, PHONE_PATTERN } from "./rules";

/**
 * Reusable zod fields with Arabic messages, matching the API's rules.
 * Page schemas are built from these so the same field is checked the same
 * way everywhere, and the messages match what the API would answer.
 */

const tooLong = (max: number) => `النص طويل جداً (الحد الأقصى ${max} حرف)`;

/** Trimmed text that must not be empty. */
export function requiredText(label: string, { min = 1, max }: { min?: number; max: number }) {
  const lengthMessage =
    min > 1 ? `${label} يجب أن يكون بين ${min} و ${max} حرفاً` : `${label} مطلوب`;
  return z.string().trim().min(min, lengthMessage).max(max, min > 1 ? lengthMessage : tooLong(max));
}

/** Trimmed email address. */
export const email = z
  .string()
  .trim()
  .min(1, "البريد الإلكتروني مطلوب")
  .max(EMAIL_MAX_LENGTH, tooLong(EMAIL_MAX_LENGTH))
  .pipe(z.email("البريد الإلكتروني غير صالح"));

/** Password typed at sign-in: no strength rule, since older accounts may predate it. */
export const currentPassword = z
  .string()
  .min(1, "كلمة المرور مطلوبة")
  .max(PASSWORD_MAX_LENGTH, tooLong(PASSWORD_MAX_LENGTH));

/** A password being set: the API's length policy. Never trimmed. */
export const newPassword = z
  .string()
  .min(1, "كلمة المرور مطلوبة")
  .min(PASSWORD_MIN_LENGTH, `كلمة المرور يجب أن تتكون من ${PASSWORD_MIN_LENGTH} أحرف على الأقل`)
  .max(PASSWORD_MAX_LENGTH, tooLong(PASSWORD_MAX_LENGTH));

/** Optional trimmed text; "" means "no value" (the API stores null). */
export const optionalText = (max: number) => z.string().trim().max(max, tooLong(max));

/** Optional phone number. */
export const optionalPhone = z
  .string()
  .trim()
  .refine((value) => value === "" || PHONE_PATTERN.test(value), "رقم الهاتف غير صالح");

/** Required phone number. */
export const requiredPhone = z
  .string()
  .trim()
  .min(1, "رقم الهاتف مطلوب")
  .refine((value) => PHONE_PATTERN.test(value), "رقم الهاتف غير صالح");

/** Optional email address. */
export const optionalEmail = z
  .string()
  .trim()
  .max(EMAIL_MAX_LENGTH, tooLong(EMAIL_MAX_LENGTH))
  .refine((value) => value === "" || z.email().safeParse(value).success, "البريد الإلكتروني غير صالح");

/** Optional calendar date from `<input type="date">` (YYYY-MM-DD). */
export const optionalDate = z
  .string()
  .refine((value) => value === "" || DATE_ONLY_PATTERN.test(value), "التاريخ غير صالح");

/** Largest money amount the API accepts. */
const MAX_AMOUNT = 10_000_000_000;

/**
 * Money typed in a form, kept as text until it is sent ("" when `optional`).
 * Same limits as the API: not negative, at most two decimals.
 */
export const amountText = (label: string, { optional = false, positive = false } = {}) =>
  z
    .string()
    .trim()
    .refine((value) => value !== "" || optional, `${label} مطلوب`)
    .refine((value) => value === "" || Number.isFinite(Number(value)), `${label} يجب أن يكون رقماً`)
    .refine((value) => !(Number(value) < 0), `${label} لا يمكن أن يكون سالباً`)
    .refine((value) => value === "" || !positive || Number(value) !== 0, `${label} يجب أن يكون أكبر من صفر`)
    .refine((value) => !(Number(value) > MAX_AMOUNT), `${label} كبير جداً`)
    .refine((value) => !/\.\d{3,}$/.test(value), `${label} يقبل رقمين بعد الفاصلة على الأكثر`);
