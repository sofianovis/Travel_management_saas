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
