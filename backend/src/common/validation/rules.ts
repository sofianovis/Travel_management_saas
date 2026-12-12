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

/** Generic Arabic validation messages, so the UI never shows library English. */
export const MSG = {
  string: 'القيمة يجب أن تكون نصاً',
  tooLong: (max: number) => `النص طويل جداً (الحد الأقصى ${max} حرف)`,
  email: 'البريد الإلكتروني غير صالح',
  phone: 'رقم الهاتف غير صالح',
  date: 'التاريخ غير صالح (الصيغة المطلوبة YYYY-MM-DD)',
  invalidChoice: 'القيمة المختارة غير صالحة',
  image: 'الصورة يجب أن تكون بصيغة JPEG أو PNG أو WebP',
  imageTooLarge: 'حجم الصورة كبير جداً',
} as const;

/** Calendar date as sent by `<input type="date">`. */
export const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Inline JPEG/PNG/WebP image produced by the browser (canvas.toDataURL). SVG is refused. */
export const IMAGE_DATA_URL_PATTERN = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

/** Loose phone check: digits with optional +, spaces, dashes, dots, parentheses. */
export const PHONE_PATTERN = /^\+?[0-9\s().-]{6,20}$/;
