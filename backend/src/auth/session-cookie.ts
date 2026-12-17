/**
 * The refresh-token cookie.
 *
 * - httpOnly: page scripts cannot read it, so an injected script cannot
 *   steal the session (audit S9).
 * - SameSite=Strict: other sites cannot make the browser send it.
 * - Path=AUTH_COOKIE_PATH (/api/auth): sent only to the refresh and
 *   sign-out endpoints, through the frontend's same-origin /api proxy.
 * - Secure in production (HTTPS only).
 */
import { ForbiddenException } from '@nestjs/common';
import type { Request, Response } from 'express';
import { env } from '../config/env.js';
import type { IssuedRefreshToken } from './refresh-tokens.service.js';
import { say } from '../common/i18n/language.js';

export const REFRESH_COOKIE = 'elnouzalaa_rt';

/**
 * Header the frontend sends on cookie-authenticated calls. A cross-site form
 * cannot set custom headers, and a cross-site script would need a CORS
 * preflight the API refuses, so requiring it blocks CSRF on top of SameSite.
 */
export const CSRF_HEADER = 'x-requested-with';

const cookieOptions = () => ({
  httpOnly: true,
  sameSite: 'strict' as const,
  secure: env().NODE_ENV === 'production',
  path: env().AUTH_COOKIE_PATH,
});

export function setRefreshCookie(res: Response, refresh: IssuedRefreshToken) {
  res.cookie(REFRESH_COOKIE, refresh.token, { ...cookieOptions(), expires: refresh.expiresAt });
}

export function clearRefreshCookie(res: Response) {
  res.clearCookie(REFRESH_COOKIE, cookieOptions());
}

/** The refresh token from the Cookie header, if any (no cookie-parser needed for one value). */
export function readRefreshCookie(req: Request): string | undefined {
  const header = req.headers.cookie;
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator > 0 && part.slice(0, separator).trim() === REFRESH_COOKIE) {
      const value = part.slice(separator + 1).trim();
      try {
        return decodeURIComponent(value) || undefined;
      } catch {
        return undefined;
      }
    }
  }
  return undefined;
}

export function assertCsrfHeader(req: Request) {
  if (!req.headers[CSRF_HEADER]) throw new ForbiddenException(say('طلب غير مسموح', 'Requête non autorisée'));
}
