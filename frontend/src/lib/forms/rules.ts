/**
 * The frontend's copy of the API's shared validation rules
 * (backend/src/common/validation/rules.ts), so forms reject what the API
 * would reject before sending it.
 *
 * Kept free of imports: the backend's frontend-contract spec loads this file
 * and fails when a rule differs from the API's.
 */

/** Minimum length for new passwords. Sign-in does not check it. */
export const PASSWORD_MIN_LENGTH = 8;
/** Longest accepted password. */
export const PASSWORD_MAX_LENGTH = 128;

/** DNS label: 3-63 chars, lowercase letters, digits and inner hyphens. */
export const SUBDOMAIN_PATTERN = /^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])$/;

/** Subdomains the API never gives to an agency. */
export const RESERVED_SUBDOMAINS = ["www", "api", "app", "admin", "mail", "static", "cdn", "auth", "dashboard"];

/** Longest accepted email address. */
export const EMAIL_MAX_LENGTH = 254;

/** Loose phone check: digits with optional +, spaces, dashes, dots, parentheses. */
export const PHONE_PATTERN = /^\+?[0-9\s().-]{6,20}$/;

/** An Algerian bank (RIB) or postal (RIP) account number: 20 digits. */
export const RIB_PATTERN = /^[0-9]{20}$/;

/** Calendar date as sent by `<input type="date">`. */
export const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
