/**
 * Helpers shared by the e2e files: start the built API on a free port,
 * call it, create agencies and staff, and reach the test database directly
 * for the few things the API cannot do (e.g. make a platform admin).
 *
 * Each file calls `startApi()` in `beforeAll` and `api.stop()` in `afterAll`.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { createHmac, randomUUID } from 'node:crypto';
import { createServer } from 'node:net';
import { resolve } from 'node:path';
import { Client } from 'pg';
import { inject, vi } from 'vitest';

const BACKEND_DIR = resolve(import.meta.dirname, '../../..');
export const PASSWORD = 'longenough';

export interface Reply<T = any> {
  status: number;
  json: T;
  headers: Headers;
}

export interface Session {
  token: string;
  user: { id: string; name: string; email: string; agencyId: string; branchId: string | null; role: string };
}

function freePort(): Promise<number> {
  return new Promise((done, fail) => {
    const server = createServer();
    server.unref();
    server.on('error', fail);
    server.listen(0, () => {
      const { port } = server.address() as { port: number };
      server.close(() => done(port));
    });
  });
}

/** A short unique suffix for subdomains and emails, so files never collide. */
export const uniqueTag = () => randomUUID().slice(0, 8);

export class Api {
  readonly db: Client;
  private readonly logs: string[] = [];

  private constructor(
    readonly base: string,
    private readonly child: ChildProcess,
  ) {
    this.db = new Client({ connectionString: inject('e2e').databaseUrl });
    child.stdout?.on('data', (chunk) => this.logs.push(String(chunk)));
    child.stderr?.on('data', (chunk) => this.logs.push(String(chunk)));
  }

  /** Starts `node dist/main.js` against the test database and waits until it answers. */
  static async start(extraEnv: Record<string, string> = {}): Promise<Api> {
    const settings = inject('e2e');
    const port = await freePort();
    const child = spawn(process.execPath, ['dist/main.js'], {
      cwd: BACKEND_DIR,
      env: {
        ...process.env,
        NODE_ENV: 'test',
        PORT: String(port),
        DATABASE_URL: settings.databaseUrl,
        JWT_SECRET: settings.jwtSecret,
        JWT_EXPIRES_IN: '1h',
        FILES_DIR: settings.filesDir,
        ...extraEnv,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const api = new Api(`http://127.0.0.1:${port}`, child);
    await api.db.connect();

    // A few seconds in practice; shorter than hookTimeout, so that this error and its log are what one sees.
    const deadline = Date.now() + 90_000;
    while (Date.now() < deadline) {
      if (child.exitCode !== null) break;
      try {
        if ((await fetch(api.base + '/health/live')).ok) return api;
      } catch {
        // not listening yet
      }
      await new Promise((r) => setTimeout(r, 200));
    }
    await api.stop();
    throw new Error(`API did not start:\n${api.logs.join('')}`);
  }

  async stop() {
    this.child.kill();
    await this.db.end().catch(() => undefined);
  }

  async call<T = any>(method: string, path: string, token?: string | null, body?: unknown, headers: Record<string, string> = {}): Promise<Reply<T>> {
    const res = await fetch(this.base + path, {
      method,
      headers: {
        ...headers,
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let json: any;
    try {
      json = JSON.parse(text);
    } catch {
      json = text;
    }
    return { status: res.status, json, headers: res.headers };
  }

  /**
   * A session-endpoint call as the browser makes it: the refresh cookie and
   * the anti-CSRF header (unless `csrf` is false).
   */
  async cookieCall(path: string, cookie: string | null, csrf = true): Promise<Reply & { cookie?: string; setCookie?: string }> {
    const res = await fetch(this.base + path, {
      method: 'POST',
      headers: {
        ...(cookie ? { Cookie: `${REFRESH_COOKIE}=${cookie}` } : {}),
        ...(csrf ? { 'X-Requested-With': 'fetch' } : {}),
      },
    });
    const text = await res.text();
    const setCookie = res.headers.get('set-cookie') ?? undefined;
    return {
      status: res.status,
      json: text ? JSON.parse(text) : undefined,
      headers: res.headers,
      setCookie,
      cookie: refreshCookieOf(setCookie),
    };
  }

  /** A save with the key of its window: the same key again is the same save (docs/SAVING.md). */
  save = <T = any>(path: string, token: string, body: unknown, key: string) => this.call<T>('POST', path, token, body, { 'Idempotency-Key': key });

  get = <T = any>(path: string, token?: string | null) => this.call<T>('GET', path, token);
  post = <T = any>(path: string, token: string | null, body?: unknown) => this.call<T>('POST', path, token, body ?? {});
  patch = <T = any>(path: string, token: string, body: unknown) => this.call<T>('PATCH', path, token, body);
  del = <T = any>(path: string, token: string) => this.call<T>('DELETE', path, token);

  login(email: string, password = PASSWORD) {
    return this.post('/auth/login', null, { email, password });
  }

  /**
   * Registers a new agency through the public endpoint (limited to 5 per
   * API process, so a file creates at most 4 and keeps one for tests).
   */
  async registerAgency(label = 'agency'): Promise<Session> {
    const tag = `${label}-${uniqueTag()}`;
    const res = await this.post('/auth/register', null, {
      agencyName: 'وكالة اختبار',
      subdomain: `e2e-${tag}`,
      adminName: 'مدير الاختبار',
      email: `admin-${tag}@example.invalid`,
      password: PASSWORD,
    });
    if (res.status !== 201) throw new Error(`register failed: ${res.status} ${JSON.stringify(res.json)}`);
    return { token: res.json.access_token, user: res.json.user };
  }

  /** Creates a staff account in the admin's agency and signs it in. */
  async addStaff(admin: Session, role: 'admin' | 'branch_manager' | 'employee', branchId: string | null): Promise<Session> {
    const email = `${role}-${uniqueTag()}@example.invalid`;
    const created = await this.post('/settings/users', admin.token, { name: 'موظف', email, password: PASSWORD, role, branchId: branchId ?? '' });
    if (created.status !== 201) throw new Error(`add staff failed: ${created.status} ${JSON.stringify(created.json)}`);
    const signedIn = await this.login(email);
    if (signedIn.status !== 200) throw new Error(`staff login failed: ${signedIn.status}`);
    return { token: signedIn.json.access_token, user: signedIn.json.user };
  }

  async addBranch(admin: Session, name = 'فرع ثان'): Promise<string> {
    const res = await this.post('/settings/branches', admin.token, { name });
    if (res.status !== 201) throw new Error(`add branch failed: ${res.status}`);
    return res.json.id;
  }

  /** Platform admins cannot be created through the API on purpose. */
  async makePlatformAdmin(session: Session) {
    await this.db.query(`UPDATE "User" SET role = 'superadmin' WHERE id = $1`, [session.user.id]);
  }

  /** Server output so far, for failure messages. */
  get output() {
    return this.logs.join('');
  }
}

export const startApi = (extraEnv?: Record<string, string>) => Api.start(extraEnv);

export const REFRESH_COOKIE = 'elnouzalaa_rt';

/** The refresh token a Set-Cookie header sets (undefined when it clears it or sets none). */
export function refreshCookieOf(setCookie: string | null | undefined): string | undefined {
  const match = setCookie?.match(new RegExp(`${REFRESH_COOKIE}=([^;]*)`));
  return match && match[1] ? decodeURIComponent(match[1]) : undefined;
}

/** Signs a token with the test secret, to prove the API ignores forged claims. */
export function forgeToken(claims: Record<string, unknown>): string {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ iat: now, exp: now + 3600, ...claims })}`;
  const signature = createHmac('sha256', inject('e2e').jwtSecret).update(unsigned).digest('base64url');
  return `${unsigned}.${signature}`;
}

/** Reads a token's claims without checking it. */
export function claimsOf(token: string): Record<string, any> {
  return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());
}

/**
 * Repeats a check until it passes, for 5 seconds at most, and returns its
 * result. For what the API still does after it has answered: activity log,
 * clean-up of files, emails, request log. A fixed pause before a single check
 * is too short the day the machine is busy.
 */
export const eventually = <T>(check: () => T | Promise<T>): Promise<T> => vi.waitFor(check, { timeout: 5_000 });

/**
 * A moment that has just passed, as the API stores it: UTC, in a column without
 * a time zone. By this machine's clock, which is also the API's; the database's
 * now() would be wrong as soon as its time zone is not UTC.
 */
export const secondsAgo = (seconds: number) => new Date(Date.now() - seconds * 1000).toISOString();

/** Today's date in Algiers, as the API dates payments ("YYYY-MM-DD"). */
export const businessToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Algiers' }).format(new Date());

export interface LedgerRow {
  type: string;
  category: string;
  amount: string; // numeric as text: exact
  method: string;
  source: string;
  bookingId: string | null;
  umrahBookingId: string | null;
  shiftId: string | null;
  branchId: string | null;
  date: string;
}

/**
 * Finance entries whose `ref` is a pilgrim id or a booking number, oldest
 * first. Booking numbers repeat between agencies: pass the agency too.
 */
export async function ledgerFor(api: Api, ref: string, agencyId?: string): Promise<LedgerRow[]> {
  const { rows } = await api.db.query<LedgerRow>(
    `SELECT type, category, amount::text AS amount, method, source, "bookingId", "umrahBookingId", "shiftId", "branchId", date::text AS date
       FROM "FinanceTransaction" WHERE ref = $1 AND ($2::text IS NULL OR "agencyId" = $2) ORDER BY "createdAt"`,
    [ref, agencyId ?? null],
  );
  return rows;
}

/** Income minus expenses, in DA. */
export const netOf = (rows: LedgerRow[]) => rows.reduce((sum, r) => sum + (r.type === 'income' ? 1 : -1) * Number(r.amount), 0);
