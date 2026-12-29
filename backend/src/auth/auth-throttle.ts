import { ThrottlerModule } from '@nestjs/throttler';
import { say } from '../common/i18n/language.js';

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
 * The account a sign-in ticket is for (two-step sign-in), read without
 * checking the signature: only to count attempts, the endpoint checks it.
 */
function ticketAccount(ticket: string): string {
  try {
    const claims: unknown = JSON.parse(Buffer.from(ticket.split('.')[1] ?? '', 'base64url').toString());
    return typeof claims === 'object' && claims !== null && 'sub' in claims && typeof claims.sub === 'string' ? claims.sub : '';
  } catch {
    return '';
  }
}

/**
 * The account being tried: the email, normalised so "A@x.dz " and "a@x.dz"
 * share a counter, the ticket of a sign-in waiting for its code, or the
 * signed-in user (changing a password).
 */
const accountOf = (req: Record<string, any>): string =>
  typeof req.body?.email === 'string'
    ? req.body.email.trim().toLowerCase()
    : typeof req.body?.ticket === 'string'
      ? ticketAccount(req.body.ticket)
      : (req.user?.userId ?? '');

/** "Too many attempts", and in how many minutes the next one is accepted (rounded up: never too early). */
export function waitMessage(seconds: number): string {
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  return say(`محاولات كثيرة جداً. أعد المحاولة بعد ${inMinutes(minutes)}.`, `Trop de tentatives. Réessayez dans ${inMinutes(minutes)}.`);
}

/** Arabic has a word of its own for one and for two, and another form from three to ten. */
function inMinutes(minutes: number): string {
  if (minutes === 1) return say('دقيقة واحدة', 'une minute');
  if (minutes === 2) return say('دقيقتين', 'deux minutes');
  if (minutes <= 10) return say(`${minutes} دقائق`, `${minutes} minutes`);
  return say(`${minutes} دقيقة`, `${minutes} minutes`);
}

export const AuthThrottlerModule = ThrottlerModule.forRoot({
  errorMessage: (_context, { timeToBlockExpire }) => waitMessage(timeToBlockExpire),
  throttlers: [
    // Per IP: generous, because an agency's staff often share one office IP,
    // but stops one machine from trying passwords across many accounts.
    { name: 'ip', ttl: 15 * MINUTE, limit: 30, getTracker: ipOf },
    // Per IP + account: stops guessing one account's password.
    { name: 'account', ttl: 15 * MINUTE, limit: 10, getTracker: (req) => `${ipOf(req)}|${accountOf(req)}` },
  ],
});

/**
 * Codes of two-step sign-in: 5 tries per 15 minutes per account, from any
 * address, so that spreading the guesses over many machines does not help
 * (each try has 3 chances in a million).
 */
export const CODE_LIMIT = { account: { ttl: 15 * MINUTE, limit: 5, getTracker: (req: Record<string, any>) => `code|${accountOf(req)}` } };

/**
 * "Forgot password": 3 links per hour per address, from any IP, so that
 * nobody can flood someone's mailbox (the per-IP limit applies as well).
 */
export const RESET_LIMIT = { account: { ttl: 60 * MINUTE, limit: 3, getTracker: (req: Record<string, any>) => `reset|${accountOf(req)}` } };

/** Registration creates an agency: a few per hour per IP is plenty. */
export const REGISTER_LIMIT = { ip: { ttl: 60 * MINUTE, limit: 5 } };
