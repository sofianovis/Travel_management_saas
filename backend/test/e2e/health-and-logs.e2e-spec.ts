import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { inject } from 'vitest';
import { eventually, startApi, type Api, type Session } from './support/api.js';

let api: Api;
let admin: Session;
beforeAll(async () => {
  api = await startApi({ LOG_FORMAT: 'json' });
  admin = await api.registerAgency('logs');
});
afterAll(() => api?.stop());

/** The JSON log lines of one request. They are written when the response closes, just after the client has it. */
const linesOf = (requestId: string): Promise<Record<string, unknown>[]> =>
  eventually(() => {
    const lines = api.output.split('\n').filter((line) => line.startsWith('{') && line.includes(requestId));
    expect(lines).not.toHaveLength(0);
    return lines.map((line) => JSON.parse(line) as Record<string, unknown>);
  });

describe('health checks', () => {
  it('are public and report the database and the files folder', async () => {
    expect((await api.get('/health/live')).json).toEqual({ status: 'ok' });
    const ready = await api.get('/health/ready');
    expect(ready.status).toBe(200);
    expect(ready.json).toEqual({ status: 'ok', checks: { database: true, files: true } });
  });
});

describe('request log', () => {
  it('writes one JSON line per request, with who and how long, and returns its id', async () => {
    const res = await api.get('/tasks', admin.token);
    const id = res.headers.get('x-request-id')!;
    const lines = await linesOf(id);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({
      level: 'log',
      context: 'Request',
      requestId: id,
      method: 'GET',
      path: '/tasks',
      status: 200,
      userId: admin.user.id,
      agencyId: admin.user.agencyId,
    });
    expect(lines[0].durationMs).toEqual(expect.any(Number));
  });

  it('never contains what was searched for, typed or used to sign in', async () => {
    await api.get('/customers?search=SECRETNAME', admin.token);
    await api.post('/auth/login', null, { email: admin.user.email, password: 'SECRETPASSWORD' });
    const refused = await api.get('/customers?search=SECRETNAME');
    expect(await linesOf(refused.headers.get('x-request-id')!)).toMatchObject([{ status: 401, path: '/customers' }]);
    expect(api.output).not.toContain('SECRET');
    expect(api.output).not.toContain(admin.token);
  });
});

describe('make-platform-admin', () => {
  /** What the program printed, how it ended, and how many ms it stayed open after its last word. */
  const run = (...args: string[]) =>
    new Promise<{ printed: string; code: number | null; stayedOpen: number }>((done, fail) => {
      const program = spawn(process.execPath, ['dist/cli/make-platform-admin.js', ...args], {
        cwd: resolve(import.meta.dirname, '../..'),
        env: { ...process.env, DATABASE_URL: inject('e2e').databaseUrl, JWT_SECRET: inject('e2e').jwtSecret },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      let printed = '';
      let lastWord = Date.now();
      for (const output of [program.stdout, program.stderr]) {
        output.on('data', (chunk) => {
          printed += String(chunk);
          lastWord = Date.now();
        });
      }
      program.once('error', fail);
      program.once('close', (code) => done({ printed, code, stayedOpen: Date.now() - lastWord }));
    });

  it('promotes an existing account, which then reaches the platform pages', async () => {
    expect((await api.get('/system-admin/agencies', admin.token)).status).toBe(403);
    const promoted = await run(admin.user.email.toUpperCase());
    expect(promoted).toMatchObject({ code: 0, printed: expect.stringContaining('is now a platform admin') });
    // It gives the terminal back at once: idle database connections stay open for 10 seconds.
    expect(promoted.stayedOpen).toBeLessThan(5_000);
    expect((await api.get('/system-admin/agencies', admin.token)).status).toBe(200);
    expect(await run(admin.user.email)).toMatchObject({ code: 0, printed: expect.stringContaining('already') });
  });

  it('refuses an unknown email', async () => {
    expect(await run('nobody@example.invalid')).toMatchObject({ code: 1, printed: expect.stringContaining('No account uses') });
  });
});
