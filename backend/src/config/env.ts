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

export interface Env {
  NODE_ENV: NodeEnv;
  PORT: number;
  DATABASE_URL: string;
  /** HMAC secret used to sign access tokens. Min 32 chars. */
  JWT_SECRET: string;
  /** Access-token lifetime, in a format accepted by `jsonwebtoken` (e.g. "15m", "7d"). */
  JWT_EXPIRES_IN: string;
  /** Browser origins allowed to call the API. */
  CORS_ORIGINS: string[];
  /** Absolute path of the private folder holding uploaded files (never served statically). */
  FILES_DIR: string;
}

const MIN_JWT_SECRET_LENGTH = 32;
const NODE_ENVS: readonly NodeEnv[] = ['development', 'production', 'test'];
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

  const jwtExpiresIn = value('JWT_EXPIRES_IN') ?? '7d';
  if (!DURATION_PATTERN.test(jwtExpiresIn)) {
    problems.push(`JWT_EXPIRES_IN must look like "900", "15m", "12h" or "7d" (got "${jwtExpiresIn}")`);
  }

  const corsOrigins = (value('CORS_ORIGINS') ?? 'http://localhost:3000,http://localhost:3001')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  const badOrigins = corsOrigins.filter((origin) => !/^https?:\/\/[^/\s]+$/.test(origin));
  if (badOrigins.length > 0) {
    problems.push(`CORS_ORIGINS entries must be origins like https://app.example.com (invalid: ${badOrigins.join(', ')})`);
  }

  // Relative paths are resolved from the backend folder (the process cwd).
  const filesDir = resolve(value('FILES_DIR') ?? 'storage');

  if (problems.length > 0) {
    throw new EnvValidationError(problems);
  }

  return {
    NODE_ENV: nodeEnv,
    PORT: port,
    DATABASE_URL: databaseUrl!,
    JWT_SECRET: jwtSecret!,
    JWT_EXPIRES_IN: jwtExpiresIn,
    CORS_ORIGINS: corsOrigins,
    FILES_DIR: filesDir,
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
