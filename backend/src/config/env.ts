/**
 * Typed, validated access to environment variables.
 *
 * Why: configuration used to be read ad hoc via `process.env.X || 'fallback'`,
 * which silently shipped a hard-coded JWT secret. Every setting now goes
 * through this module, which validates once at startup and refuses to boot
 * when a required value is missing or unsafe ("fail fast").
 *
 * Kept dependency-free on purpose: the rules are simple and this avoids
 * pulling a schema library into the bootstrap path.
 */
import { resolve } from 'node:path';

export type NodeEnv = 'development' | 'production' | 'test';

/**
 * How emails leave (password reset links). `smtp`: a mail server, any
 * provider (or Mailpit on a developer's computer). `outbox`: each email is
 * written as a JSON file, never in production (tests; a computer without
 * Mailpit). `appUrl`: the website's public address, for the links.
 */
export type MailSettings =
  | { transport: 'smtp'; url: string; from: string; appUrl: string }
  | { transport: 'outbox'; dir: string; from: string; appUrl: string };

export interface Env {
  NODE_ENV: NodeEnv;
  PORT: number;
  DATABASE_URL: string;
  /** HMAC secret used to sign access tokens. Min 32 chars. */
  JWT_SECRET: string;
  /**
   * Protects two-step sign-in: encrypts the phone app secrets and signs the
   * short ticket between the password and the code. Required in production
   * (min 32 chars, not JWT_SECRET); elsewhere derived from JWT_SECRET when unset.
   */
  TWO_FACTOR_KEY: string;
  /** Access-token lifetime, in a format accepted by `jsonwebtoken` (e.g. "15m"). Short: the refresh cookie renews it. */
  JWT_EXPIRES_IN: string;
  /** A refresh token unused this many days stops working (idle timeout). */
  REFRESH_TOKEN_DAYS: number;
  /** A sign-in ends after this many days however active it is (absolute timeout). */
  SESSION_MAX_DAYS: number;
  /**
   * A just-replaced refresh token may be presented again for this many
   * seconds (two tabs refreshing at once) without being treated as stolen.
   */
  REFRESH_REUSE_GRACE_SECONDS: number;
  /** Browser path of the auth endpoints (through the frontend's /api proxy): the refresh cookie is sent only there. */
  AUTH_COOKIE_PATH: string;
  /** Express "trust proxy": which proxies may set X-Forwarded-For (the client IP used by rate limits). */
  TRUST_PROXY: boolean | number | string;
  /** Browser origins allowed to call the API. */
  CORS_ORIGINS: string[];
  /** "json": one object per line, for log tools. "pretty": coloured text. */
  LOG_FORMAT: 'json' | 'pretty';
  /** Absolute path of the private folder holding uploaded files (never served statically). */
  FILES_DIR: string;
  /** Sending emails; null in production until SMTP_URL is set: "forgot password" is then off. */
  MAIL: MailSettings | null;
}

const MIN_JWT_SECRET_LENGTH = 32;
const NODE_ENVS: readonly NodeEnv[] = ['development', 'production', 'test'];
/** An origin such as https://app.example.com: no path, no trailing slash. */
const ORIGIN_PATTERN = /^https?:\/\/[^/\s]+$/;
/** Matches values like "900", "15m", "12h", "7d". */
const DURATION_PATTERN = /^\d+[smhd]?$/;

/** Thrown when the environment is invalid; lists every problem at once. */
export class EnvValidationError extends Error {
  constructor(public readonly problems: string[]) {
    super(`Invalid environment configuration:\n  - ${problems.join('\n  - ')}`);
    this.name = 'EnvValidationError';
  }
}

/**
 * Validates a raw environment object and returns typed settings.
 * Pure function (no globals) so it can be unit-tested.
 */
export function parseEnv(raw: Record<string, string | undefined>): Env {
  const problems: string[] = [];
  const value = (key: string) => raw[key]?.trim() || undefined;

  const nodeEnv = (value('NODE_ENV') ?? 'development') as NodeEnv;
  if (!NODE_ENVS.includes(nodeEnv)) {
    problems.push(`NODE_ENV must be one of ${NODE_ENVS.join(', ')} (got "${nodeEnv}")`);
  }

  const port = Number(value('PORT') ?? 4000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    problems.push(`PORT must be an integer between 1 and 65535 (got "${value('PORT')}")`);
  }

  const databaseUrl = value('DATABASE_URL');
  if (!databaseUrl) {
    problems.push('DATABASE_URL is required');
  } else if (!/^postgres(ql)?:\/\//.test(databaseUrl)) {
    problems.push('DATABASE_URL must be a postgres:// or postgresql:// connection string');
  }

  const jwtSecret = value('JWT_SECRET');
  if (!jwtSecret) {
    problems.push('JWT_SECRET is required (generate one with: node -e "console.log(require(\'crypto\').randomBytes(48).toString(\'base64url\'))")');
  } else if (jwtSecret.length < MIN_JWT_SECRET_LENGTH) {
    problems.push(`JWT_SECRET must be at least ${MIN_JWT_SECRET_LENGTH} characters`);
  }

  // Its own key in production: changing JWT_SECRET (to sign everybody out)
  // must not make every phone app secret unreadable.
  let twoFactorKey = value('TWO_FACTOR_KEY');
  if (twoFactorKey === undefined) {
    if (nodeEnv === 'production') problems.push('TWO_FACTOR_KEY is required in production (run infrastructure/setup.sh, or generate one like JWT_SECRET)');
    else twoFactorKey = `two-factor:${jwtSecret ?? ''}`;
  } else if (twoFactorKey.length < MIN_JWT_SECRET_LENGTH) {
    problems.push(`TWO_FACTOR_KEY must be at least ${MIN_JWT_SECRET_LENGTH} characters`);
  } else if (twoFactorKey === jwtSecret) {
    problems.push('TWO_FACTOR_KEY must differ from JWT_SECRET');
  }

  const jwtExpiresIn = value('JWT_EXPIRES_IN') ?? '15m';
  if (!DURATION_PATTERN.test(jwtExpiresIn)) {
    problems.push(`JWT_EXPIRES_IN must look like "900", "15m", "12h" or "7d" (got "${jwtExpiresIn}")`);
  }

  // In production the web app is same-origin, so nothing else is allowed by default.
  const corsOrigins = (value('CORS_ORIGINS') ?? (nodeEnv === 'production' ? '' : 'http://localhost:3000,http://localhost:3001'))
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  const badOrigins = corsOrigins.filter((origin) => !ORIGIN_PATTERN.test(origin));
  if (badOrigins.length > 0) {
    problems.push(`CORS_ORIGINS entries must be origins like https://app.example.com (invalid: ${badOrigins.join(', ')})`);
  }

  const positiveInt = (key: string, fallback: number, min: number) => {
    const raw = value(key);
    const n = raw === undefined ? fallback : Number(raw);
    if (!Number.isInteger(n) || n < min) problems.push(`${key} must be an integer of at least ${min} (got "${raw}")`);
    return n;
  };
  const refreshTokenDays = positiveInt('REFRESH_TOKEN_DAYS', 7, 1);
  const sessionMaxDays = positiveInt('SESSION_MAX_DAYS', 30, 1);
  if (sessionMaxDays < refreshTokenDays) problems.push('SESSION_MAX_DAYS must be at least REFRESH_TOKEN_DAYS');
  const reuseGrace = positiveInt('REFRESH_REUSE_GRACE_SECONDS', 30, 0);

  const authCookiePath = value('AUTH_COOKIE_PATH') ?? '/api/auth';
  if (!authCookiePath.startsWith('/')) problems.push(`AUTH_COOKIE_PATH must start with "/" (got "${authCookiePath}")`);

  // "loopback" (default): only a proxy on the same machine, such as the
  // Next.js server, may report the client IP. "false" ignores the header; a
  // number trusts that many hops; anything else is an Express address list.
  const trustProxyRaw = value('TRUST_PROXY') ?? 'loopback';
  const trustProxy: boolean | number | string =
    trustProxyRaw === 'true' ? true : trustProxyRaw === 'false' ? false : /^\d+$/.test(trustProxyRaw) ? Number(trustProxyRaw) : trustProxyRaw;

  const logFormat = value('LOG_FORMAT') ?? (nodeEnv === 'production' ? 'json' : 'pretty');
  if (logFormat !== 'json' && logFormat !== 'pretty') problems.push(`LOG_FORMAT must be json or pretty (got "${logFormat}")`);

  // Relative paths are resolved from the backend folder (the process cwd).
  const filesDir = resolve(value('FILES_DIR') ?? 'storage');

  // Email. In production nothing is assumed: without SMTP_URL the
  // "forgot password" feature stays off, and with it, the sender and the
  // site's address must be given (a link must never point to a guess).
  const production = nodeEnv === 'production';
  const smtpUrl = value('SMTP_URL');
  if (smtpUrl !== undefined && !/^smtps?:\/\/[^\s]+$/.test(smtpUrl)) {
    problems.push('SMTP_URL must look like smtp://user:password@host:587 or smtps://user:password@host:465');
  }
  const mailFrom = value('MAIL_FROM') ?? (production ? undefined : 'Elnouzalaa <no-reply@localhost>');
  const appUrl = value('APP_URL') ?? (production ? undefined : 'http://localhost:3001');
  let mail: MailSettings | null = null;
  if (smtpUrl !== undefined || !production) {
    if (mailFrom === undefined) problems.push('MAIL_FROM is required with SMTP_URL (e.g. "Elnouzalaa <no-reply@your-domain.dz>")');
    // "name@host" or "Name <name@host>".
    else if (!/[^\s<>@]+@[^\s<>@]+>?$/.test(mailFrom)) problems.push(`MAIL_FROM must end with an email address (got "${mailFrom}")`);
    if (appUrl === undefined) problems.push('APP_URL is required with SMTP_URL: the address of the website, e.g. https://app.your-domain.dz');
    else if (!ORIGIN_PATTERN.test(appUrl)) problems.push(`APP_URL must be an address like https://app.example.com, without a path (got "${appUrl}")`);
    mail =
      smtpUrl !== undefined
        ? { transport: 'smtp', url: smtpUrl, from: mailFrom!, appUrl: appUrl! }
        : { transport: 'outbox', dir: resolve(value('MAIL_OUTBOX_DIR') ?? 'mail-outbox'), from: mailFrom!, appUrl: appUrl! };
  }

  if (problems.length > 0) {
    throw new EnvValidationError(problems);
  }

  return {
    NODE_ENV: nodeEnv,
    PORT: port,
    DATABASE_URL: databaseUrl!,
    JWT_SECRET: jwtSecret!,
    TWO_FACTOR_KEY: twoFactorKey!,
    JWT_EXPIRES_IN: jwtExpiresIn,
    REFRESH_TOKEN_DAYS: refreshTokenDays,
    SESSION_MAX_DAYS: sessionMaxDays,
    REFRESH_REUSE_GRACE_SECONDS: reuseGrace,
    AUTH_COOKIE_PATH: authCookiePath,
    TRUST_PROXY: trustProxy,
    CORS_ORIGINS: corsOrigins,
    LOG_FORMAT: logFormat as Env['LOG_FORMAT'],
    FILES_DIR: filesDir,
    MAIL: mail,
  };
}

let cached: Env | undefined;

/**
 * Returns the validated environment, parsing `process.env` on first call.
 * `main.ts` calls this before creating the Nest app so a bad config stops
 * the process immediately with a readable message.
 */
export function env(): Env {
  cached ??= parseEnv(process.env);
  return cached;
}
