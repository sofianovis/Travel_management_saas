import { later } from '../i18n/language.js';

/**
 * Shared validation rules, so the same field is validated the same way in
 * every DTO (registration, user management, ...).
 */

/** Minimum length for new passwords. Existing passwords are not re-checked. */
export const PASSWORD_MIN_LENGTH = 8;
/** bcrypt only uses the first 72 bytes; 128 chars also bounds hashing cost. */
export const PASSWORD_MAX_LENGTH = 128;

/** DNS label: 3-63 chars, lowercase letters, digits and inner hyphens. */
export const SUBDOMAIN_PATTERN = /^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])$/;

/** Subdomains that must never be given to an agency. */
export const RESERVED_SUBDOMAINS = ['www', 'api', 'app', 'admin', 'mail', 'static', 'cdn', 'auth', 'dashboard'];

/** Generic validation messages, so the UI never shows library English. */
export const MSG = {
  string: later('القيمة يجب أن تكون نصاً', 'La valeur doit être un texte'),
  tooLong: (max: number) => later(`النص طويل جداً (الحد الأقصى ${max} حرف)`, `Texte trop long (${max} caractères au maximum)`),
  email: later('البريد الإلكتروني غير صالح', 'Adresse e-mail non valide'),
  phone: later('رقم الهاتف غير صالح', 'Numéro de téléphone non valide'),
  date: later('التاريخ غير صالح (الصيغة المطلوبة YYYY-MM-DD)', 'Date non valide (format attendu : AAAA-MM-JJ)'),
  invalidChoice: later('القيمة المختارة غير صالحة', 'La valeur choisie n’est pas valide'),
} as const;

/** Calendar date as sent by `<input type="date">`. */
export const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** No date outside these: "0026-03-05" is a year half typed (frontend: lib/forms/typed.ts). */
export const FIRST_DAY = '1900-01-01';
export const LAST_DAY = '2100-12-31';

/** Loose phone check: digits with optional +, spaces, dashes, dots, parentheses. */
export const PHONE_PATTERN = /^\+?[0-9\s().-]{6,20}$/;
