/**
 * Frontend configuration.
 *
 * The browser calls the API on this site's own origin, under /api; the
 * Next.js server forwards those requests to the backend (next.config.ts,
 * API_INTERNAL_URL). Same origin is what lets the session's refresh token
 * live in an httpOnly cookie.
 */

/** Base path of the API, without a trailing slash. */
export const API_URL = "/api";

/**
 * The platform's support line, shown at the bottom of every agency's menu.
 * A placeholder until the real number is given (docs/PHASE_1_CONTROL.md,
 * decision 4): change it here only. Digits and dashes; `tel:` keeps the digits.
 */
export const SUPPORT_PHONE = "0555-00-00-00";
