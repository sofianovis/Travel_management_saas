import { resolve } from 'node:path';
import { EnvValidationError, parseEnv } from './env.js';

const VALID = {
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
  JWT_SECRET: 'x'.repeat(48),
};
/** Production also needs its own two-step sign-in key. */
const PRODUCTION = { ...VALID, NODE_ENV: 'production', TWO_FACTOR_KEY: 'k'.repeat(48) };

describe('parseEnv', () => {
  it('accepts a minimal valid environment and applies defaults', () => {
    const env = parseEnv(VALID);
    expect(env).toEqual({
      NODE_ENV: 'development',
      PORT: 4000,
      DATABASE_URL: VALID.DATABASE_URL,
      JWT_SECRET: VALID.JWT_SECRET,
      TWO_FACTOR_KEY: `two-factor:${VALID.JWT_SECRET}`,
      JWT_EXPIRES_IN: '15m',
      REFRESH_TOKEN_DAYS: 7,
      SESSION_MAX_DAYS: 30,
      REFRESH_REUSE_GRACE_SECONDS: 30,
      AUTH_COOKIE_PATH: '/api/auth',
      TRUST_PROXY: 'loopback',
      CORS_ORIGINS: ['http://localhost:3000', 'http://localhost:3001'],
      LOG_FORMAT: 'pretty',
      FILES_DIR: resolve('storage'),
      MAIL: { transport: 'outbox', dir: resolve('mail-outbox'), from: 'Elnouzalaa <no-reply@localhost>', appUrl: 'http://localhost:3001' },
    });
  });

  it('resolves FILES_DIR to an absolute path', () => {
    expect(parseEnv({ ...VALID, FILES_DIR: 'data/files' }).FILES_DIR).toBe(resolve('data/files'));
  });

  it('parses explicit values', () => {
    const env = parseEnv({
      ...PRODUCTION,
      PORT: '8080',
      JWT_EXPIRES_IN: '15m',
      CORS_ORIGINS: 'https://app.example.dz, https://admin.example.dz',
    });
    expect(env.NODE_ENV).toBe('production');
    expect(env.PORT).toBe(8080);
    expect(env.JWT_EXPIRES_IN).toBe('15m');
    expect(env.CORS_ORIGINS).toEqual(['https://app.example.dz', 'https://admin.example.dz']);
  });

  it('in production: JSON logs, and no other origin allowed unless listed', () => {
    const env = parseEnv(PRODUCTION);
    expect(env.LOG_FORMAT).toBe('json');
    expect(env.CORS_ORIGINS).toEqual([]);
    expect(() => parseEnv({ ...VALID, LOG_FORMAT: 'xml' })).toThrow(/LOG_FORMAT/);
  });

  it('refuses to start without JWT_SECRET (no hard-coded fallback)', () => {
    expect(() => parseEnv({ DATABASE_URL: VALID.DATABASE_URL })).toThrow(/JWT_SECRET is required/);
  });

  it('rejects a short JWT_SECRET', () => {
    expect(() => parseEnv({ ...VALID, JWT_SECRET: 'SUPER_SECRET_KEY_123' })).toThrow(/at least 32/);
  });

  it('email: files outside production, off in production until SMTP_URL, then fully described', () => {
    expect(parseEnv({ ...VALID, NODE_ENV: 'test', MAIL_OUTBOX_DIR: 'tmp/mail' }).MAIL).toMatchObject({ transport: 'outbox', dir: resolve('tmp/mail') });
    expect(parseEnv({ ...VALID, SMTP_URL: 'smtp://localhost:1025' }).MAIL).toEqual({
      transport: 'smtp',
      url: 'smtp://localhost:1025',
      from: 'Elnouzalaa <no-reply@localhost>',
      appUrl: 'http://localhost:3001',
    });

    // Production: off without a mail server; with one, nothing is guessed.
    expect(parseEnv(PRODUCTION).MAIL).toBeNull();
    const smtp = { ...PRODUCTION, SMTP_URL: 'smtps://login:key@smtp.example.dz:465' };
    expect(() => parseEnv(smtp)).toThrow(/MAIL_FROM is required with SMTP_URL[\s\S]*APP_URL is required with SMTP_URL/);
    const complete = { ...smtp, MAIL_FROM: 'Agence <no-reply@example.dz>', APP_URL: 'https://app.example.dz' };
    expect(parseEnv(complete).MAIL).toEqual({ transport: 'smtp', url: smtp.SMTP_URL, from: complete.MAIL_FROM, appUrl: complete.APP_URL });

    expect(() => parseEnv({ ...complete, SMTP_URL: 'mail.example.dz' })).toThrow(/SMTP_URL must look like/);
    expect(() => parseEnv({ ...complete, APP_URL: 'https://app.example.dz/login' })).toThrow(/APP_URL must be an address/);
    expect(() => parseEnv({ ...complete, MAIL_FROM: 'Agence' })).toThrow(/MAIL_FROM must end with an email address/);
  });

  it('two-step sign-in key: its own in production, derived elsewhere', () => {
    expect(() => parseEnv({ ...VALID, NODE_ENV: 'production' })).toThrow(/TWO_FACTOR_KEY is required in production/);
    expect(() => parseEnv({ ...PRODUCTION, TWO_FACTOR_KEY: 'short' })).toThrow(/TWO_FACTOR_KEY must be at least 32/);
    expect(() => parseEnv({ ...PRODUCTION, TWO_FACTOR_KEY: VALID.JWT_SECRET })).toThrow(/must differ from JWT_SECRET/);
    expect(parseEnv(PRODUCTION).TWO_FACTOR_KEY).toBe('k'.repeat(48));
    expect(parseEnv({ ...VALID, NODE_ENV: 'test' }).TWO_FACTOR_KEY).toBe(`two-factor:${VALID.JWT_SECRET}`);
  });

  it('rejects a missing or non-postgres DATABASE_URL', () => {
    expect(() => parseEnv({ JWT_SECRET: VALID.JWT_SECRET })).toThrow(/DATABASE_URL is required/);
    expect(() => parseEnv({ ...VALID, DATABASE_URL: 'mysql://x' })).toThrow(/postgres/);
  });

  it('reports every problem at once', () => {
    try {
      parseEnv({ PORT: 'abc', CORS_ORIGINS: 'not-an-origin' });
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(EnvValidationError);
      expect((error as EnvValidationError).problems).toHaveLength(4);
    }
  });

  it('parses TRUST_PROXY as Express expects', () => {
    expect(parseEnv({ ...VALID, TRUST_PROXY: 'false' }).TRUST_PROXY).toBe(false);
    expect(parseEnv({ ...VALID, TRUST_PROXY: '1' }).TRUST_PROXY).toBe(1);
    expect(parseEnv({ ...VALID, TRUST_PROXY: 'loopback, 10.0.0.0/8' }).TRUST_PROXY).toBe('loopback, 10.0.0.0/8');
  });

  it('rejects inconsistent session lifetimes and a relative cookie path', () => {
    expect(() => parseEnv({ ...VALID, REFRESH_TOKEN_DAYS: '40', SESSION_MAX_DAYS: '30' })).toThrow(/SESSION_MAX_DAYS/);
    expect(() => parseEnv({ ...VALID, REFRESH_TOKEN_DAYS: '0' })).toThrow(/REFRESH_TOKEN_DAYS/);
    expect(() => parseEnv({ ...VALID, AUTH_COOKIE_PATH: 'api/auth' })).toThrow(/AUTH_COOKIE_PATH/);
  });
});
