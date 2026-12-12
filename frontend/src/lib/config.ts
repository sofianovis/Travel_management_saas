/**
 * Public runtime configuration for the frontend.
 *
 * NEXT_PUBLIC_* variables are inlined into the browser bundle at build time,
 * so never put secrets here. Set them in `frontend/.env.local` for development
 * or in the hosting environment for production (see `.env.example`).
 */

/** Base URL of the backend API, without a trailing slash. */
export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000').replace(/\/+$/, '');
