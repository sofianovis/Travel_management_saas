import { ThrottlerModule } from '@nestjs/throttler';
import { later } from '../common/i18n/language.js';

/**
 * Rate limits for every endpoint that checks a password (audit S9). Counters live in
 * memory: correct for one backend process.
 * `req.ip` is the client, not a proxy, when TRUST_PROXY names the proxy
 * (see main.ts).
 * TODO(roadmap step 16): shared storage (Redis) if the API runs on several
 * instances.
 */
const MINUTE = 60_000;

/** Client IP as Express sees it. */
const ipOf = (req: Record<string, any>): string => req.ip ?? req.socket?.remoteAddress ?? 'unknown';

/**
 * The account being tried: the email, normalised so "A@x.dz " and "a@x.dz"
 * share a counter, or the signed-in user (changing a password).
 */
const accountOf = (req: Record<string, any>): string =>
  typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : (req.user?.userId ?? '');

export const AuthThrottlerModule = ThrottlerModule.forRoot({
  errorMessage: later(
    'محاولات كثيرة جداً. يرجى الانتظار قليلاً ثم المحاولة مرة أخرى.',
    'Trop de tentatives. Patientez un peu, puis réessayez.',
  ),
  throttlers: [
    // Per IP: generous, because an agency's staff often share one office IP,
    // but stops one machine from trying passwords across many accounts.
    { name: 'ip', ttl: 15 * MINUTE, limit: 30, getTracker: ipOf },
    // Per IP + account: stops guessing one account's password.
    { name: 'account', ttl: 15 * MINUTE, limit: 10, getTracker: (req) => `${ipOf(req)}|${accountOf(req)}` },
  ],
});

/** Registration creates an agency: a few per hour per IP is plenty. */
export const REGISTER_LIMIT = { ip: { ttl: 60 * MINUTE, limit: 5 } };
