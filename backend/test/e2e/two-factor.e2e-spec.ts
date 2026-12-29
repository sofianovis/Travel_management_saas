/**
 * Two-step sign-in (phase 1, piece 7): a code from a phone app after the
 * password, optional for agency staff and mandatory for the platform admin;
 * ten recovery codes; turned off by the person, an admin of the agency, or
 * the platform admin. Codes are computed here the way a phone app does.
 */
import { base32Decode, hotp, totpStep } from '../../src/auth/two-factor/totp.js';
import { Api, PASSWORD, refreshCookieOf, Session, eventually, startApi } from './support/api.js';

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

let api: Api;
let admin: Session;

beforeAll(async () => {
  api = await startApi();
  admin = await api.registerAgency('two-factor');
});
afterAll(() => api?.stop());

/**
 * The next code the phone app would show. The server accepts each 30-second
 * step once and only later ones after it, so this never repeats a step: it
 * takes the current step or the next (both accepted), else waits for a new one.
 */
const lastStep = new Map<string, number>();
async function nextCode(secret: string): Promise<string> {
  for (;;) {
    const now = totpStep(new Date());
    const step = [now, now + 1].find((candidate) => candidate > (lastStep.get(secret) ?? -1));
    if (step !== undefined) {
      lastStep.set(secret, step);
      return hotp(base32Decode(secret), step);
    }
    await pause(1000);
  }
}

/** A code that is not accepted now (far from the current step). */
const wrongCode = (secret: string) => hotp(base32Decode(secret), totpStep(new Date()) + 10);

/** Turns two-step sign-in on for a signed-in account, as the account page does. */
async function turnOn(session: Session) {
  const setup = await api.post('/auth/two-factor/setup', session.token, { password: PASSWORD });
  expect(setup.status).toBe(200);
  const enabled = await api.post('/auth/two-factor/enable', session.token, { code: await nextCode(setup.json.secret) });
  expect(enabled.status).toBe(200);
  return { secret: setup.json.secret as string, recoveryCodes: enabled.json.recoveryCodes as string[] };
}

/** Waits for an entry of the activity log (written in the background) that says these words, and returns it. */
async function logged(session: Session, action: string, words = '') {
  return eventually(async () => {
    const items: { action: string; details: string }[] = (await api.get('/activity', session.token)).json.items;
    const entry = items.find((item) => item.action === action && item.details.includes(words));
    expect(entry).toBeDefined();
    return entry!;
  });
}

describe('turning it on (account page)', () => {
  it('password first, then a QR code, then the first code; ten recovery codes; stored encrypted', async () => {
    const employee = await api.addStaff(admin, 'employee', admin.user.branchId);

    expect((await api.post('/auth/two-factor/setup', employee.token, { password: 'not-the-password' })).status).toBe(400);
    const setup = await api.post('/auth/two-factor/setup', employee.token, { password: PASSWORD });
    expect(setup.status).toBe(200);
    expect(setup.json.secret).toMatch(/^[A-Z2-7]{32}$/);
    expect(setup.json.uri).toBe(
      `otpauth://totp/Elnouzalaa:${encodeURIComponent(employee.user.email)}?secret=${setup.json.secret}&issuer=Elnouzalaa&algorithm=SHA1&digits=6&period=30`,
    );

    // Encrypted at rest, and not on until the first code.
    const stored = await api.db.query(`SELECT "twoFactorSecret", "twoFactorEnabledAt" FROM "User" WHERE id = $1`, [employee.user.id]);
    expect(stored.rows[0].twoFactorSecret).toMatch(/^v1\./);
    expect(stored.rows[0].twoFactorSecret).not.toContain(setup.json.secret);
    expect(stored.rows[0].twoFactorEnabledAt).toBeNull();
    expect((await api.login(employee.user.email)).json.access_token).toBeTruthy();

    expect((await api.post('/auth/two-factor/enable', employee.token, { code: wrongCode(setup.json.secret) })).status).toBe(400);
    const enabled = await api.post('/auth/two-factor/enable', employee.token, { code: await nextCode(setup.json.secret) });
    expect(enabled.status).toBe(200);
    const codes: string[] = enabled.json.recoveryCodes;
    expect(codes).toHaveLength(10);
    for (const code of codes) expect(code).toMatch(/^[2-9A-HJ-NP-Z]{5}-[2-9A-HJ-NP-Z]{5}$/);

    const hashes = await api.db.query(`SELECT "codeHash" FROM "RecoveryCode" WHERE "userId" = $1`, [employee.user.id]);
    expect(hashes.rowCount).toBe(10);
    expect(hashes.rows.map((row) => row.codeHash)).not.toContain(codes[0].replace('-', ''));

    const status = await api.get('/auth/two-factor', employee.token);
    expect(status.json).toMatchObject({ enabled: true, recoveryCodesLeft: 10, required: false });
    expect((await api.post('/auth/two-factor/setup', employee.token, { password: PASSWORD })).status).toBe(409);
    await logged(admin, 'تفعيل التحقق بخطوتين');

    // The secret never leaves the server.
    for (const path of ['/auth/me', '/auth/two-factor', '/settings/users']) {
      expect(JSON.stringify((await api.get(path, admin.token)).json)).not.toMatch(/twoFactorSecret|v1\.|codeHash/);
    }
  });
});

describe('signing in', () => {
  it('the password gives a ticket, not a session; the code gives the session; each code works once', async () => {
    const employee = await api.addStaff(admin, 'employee', admin.user.branchId);
    const { secret } = await turnOn(employee);

    const first = await api.login(employee.user.email);
    expect(first.status).toBe(200);
    expect(first.json).toEqual({ twoFactor: 'code', ticket: expect.any(String) });
    expect(refreshCookieOf(first.headers.get('set-cookie'))).toBeUndefined();
    // The ticket is signed with its own key: it is not a session.
    expect((await api.get('/auth/me', first.json.ticket)).status).toBe(401);
    expect((await api.post('/auth/login/setup', null, { ticket: first.json.ticket })).status).toBe(401);

    expect((await api.post('/auth/login/code', null, { ticket: first.json.ticket, code: wrongCode(secret) })).status).toBe(400);
    const code = await nextCode(secret);
    const signedIn = await api.post('/auth/login/code', null, { ticket: first.json.ticket, code });
    expect(signedIn.status).toBe(200);
    expect(signedIn.json.user.id).toBe(employee.user.id);
    expect(refreshCookieOf(signedIn.headers.get('set-cookie'))).toBeTruthy();
    expect((await api.get('/auth/me', signedIn.json.access_token)).status).toBe(200);

    // The same code again, even with a new ticket: refused.
    const second = await api.login(employee.user.email);
    expect((await api.post('/auth/login/code', null, { ticket: second.json.ticket, code })).status).toBe(400);
    // An altered ticket: start again from the password.
    const [header, claims, signature] = second.json.ticket.split('.');
    const altered = [header, claims, (signature[0] === 'A' ? 'B' : 'A') + signature.slice(1)].join('.');
    const refused = await api.post('/auth/login/code', null, { ticket: altered, code: await nextCode(secret) });
    expect(refused.status).toBe(401);
    expect(refused.json.message).toContain('كلمة المرور');
  });

  it('codes: 5 tries per 15 minutes per account, then 429', async () => {
    const employee = await api.addStaff(admin, 'employee', admin.user.branchId);
    const { secret } = await turnOn(employee);
    const { json } = await api.login(employee.user.email);
    const statuses: number[] = [];
    for (let i = 0; i < 5; i++) statuses.push((await api.post('/auth/login/code', null, { ticket: json.ticket, code: wrongCode(secret) })).status);
    expect(statuses).toEqual([400, 400, 400, 400, 400]);
    expect((await api.post('/auth/login/code', null, { ticket: json.ticket, code: await nextCode(secret) })).status).toBe(429);
  });
});

describe('recovery codes', () => {
  it('each works once, typed loosely; the person is told how many are left; new ones replace the old', async () => {
    const employee = await api.addStaff(admin, 'employee', admin.user.branchId);
    const { secret, recoveryCodes } = await turnOn(employee);

    const loose = ` ${recoveryCodes[0].toLowerCase().replace('-', ' ')} `;
    const first = await api.login(employee.user.email);
    const signedIn = await api.post('/auth/login/code', null, { ticket: first.json.ticket, code: loose });
    expect(signedIn.status).toBe(200);
    expect(signedIn.json.recoveryCodesLeft).toBe(9);
    const again = await api.login(employee.user.email);
    expect((await api.post('/auth/login/code', null, { ticket: again.json.ticket, code: recoveryCodes[0] })).status).toBe(400);
    expect((await logged(admin, 'دخول برمز استرجاع')).details).toContain('9');

    const token = signedIn.json.access_token as string;
    expect((await api.get('/auth/two-factor', token)).json.recoveryCodesLeft).toBe(9);
    const renewed = await api.post('/auth/two-factor/recovery-codes', token, { code: await nextCode(secret) });
    expect(renewed.status).toBe(200);
    expect(renewed.json.recoveryCodes).toHaveLength(10);
    // An unused old code no longer works; a new one does.
    expect((await api.post('/auth/login/code', null, { ticket: again.json.ticket, code: recoveryCodes[1] })).status).toBe(400);
    expect((await api.post('/auth/login/code', null, { ticket: again.json.ticket, code: renewed.json.recoveryCodes[0] })).status).toBe(200);
  });
});

describe('turning it off', () => {
  it('by the person: the password and a code', async () => {
    const employee = await api.addStaff(admin, 'employee', admin.user.branchId);
    const { secret } = await turnOn(employee);

    expect((await api.post('/auth/two-factor/disable', employee.token, { password: 'not-the-password', code: await nextCode(secret) })).status).toBe(400);
    expect((await api.post('/auth/two-factor/disable', employee.token, { password: PASSWORD, code: wrongCode(secret) })).status).toBe(400);
    expect((await api.post('/auth/two-factor/disable', employee.token, { password: PASSWORD, code: await nextCode(secret) })).status).toBe(204);

    expect((await api.get('/auth/two-factor', employee.token)).json).toMatchObject({ enabled: false, recoveryCodesLeft: 0 });
    const stored = await api.db.query(`SELECT "twoFactorSecret" FROM "User" WHERE id = $1`, [employee.user.id]);
    expect(stored.rows[0].twoFactorSecret).toBeNull();
    expect((await api.login(employee.user.email)).json.access_token).toBeTruthy();
  });

  it('by an admin of the agency, for a lost phone: their sign-ins end; logged', async () => {
    const employee = await api.addStaff(admin, 'employee', admin.user.branchId);
    await turnOn(employee);
    const reset = `/settings/users/${employee.user.id}/two-factor/reset`;

    expect((await api.post(reset, employee.token)).status).toBe(403);
    const listed = await api.get('/settings/users', admin.token);
    expect(listed.json.find((user: { id: string }) => user.id === employee.user.id).twoFactorEnabledAt).toBeTruthy();

    const done = await api.post(reset, admin.token);
    expect(done.status).toBe(200);
    expect(done.json.twoFactorEnabledAt).toBeNull();
    expect((await api.post(reset, admin.token)).status).toBe(409);
    expect((await api.post(`/settings/users/${admin.user.id}/two-factor/reset`, admin.token)).status).toBe(409);

    const open = await api.db.query(`SELECT count(*)::int AS n FROM "RefreshToken" WHERE "userId" = $1 AND "revokedAt" IS NULL`, [employee.user.id]);
    expect(open.rows[0].n).toBe(0);
    expect((await api.login(employee.user.email)).json.access_token).toBeTruthy();
    // The admin's own entry: the one of the test above says the person did it.
    await logged(admin, 'إيقاف التحقق بخطوتين', 'لحساب موظف');
  });
});

describe('the platform admin', () => {
  let platform: Session;
  let platformSecret: string;

  it('cannot enter without it: sets it up at sign-in, then needs a code', async () => {
    const registered = await api.registerAgency('platform');
    await api.makePlatformAdmin(registered);

    const first = await api.login(registered.user.email);
    expect(first.json).toEqual({ twoFactor: 'setup', ticket: expect.any(String) });
    expect(refreshCookieOf(first.headers.get('set-cookie'))).toBeUndefined();
    expect((await api.post('/auth/login/code', null, { ticket: first.json.ticket, code: '123456' })).status).toBe(401);

    const setup = await api.post('/auth/login/setup', null, { ticket: first.json.ticket });
    expect(setup.status).toBe(200);
    platformSecret = setup.json.secret;
    const enabled = await api.post('/auth/login/enable', null, { ticket: first.json.ticket, code: await nextCode(platformSecret) });
    expect(enabled.status).toBe(200);
    expect(enabled.json.recoveryCodes).toHaveLength(10);
    expect(enabled.json.access_token).toBeTruthy();
    expect(refreshCookieOf(enabled.headers.get('set-cookie'))).toBeTruthy();
    platform = { token: enabled.json.access_token, user: enabled.json.user };

    expect((await api.get('/auth/two-factor', platform.token)).json).toMatchObject({ enabled: true, required: true });
    expect((await api.login(registered.user.email)).json.twoFactor).toBe('code');
  });

  it('resets an agency admin who lost phone and recovery codes; logged in that agency; support cannot change it', async () => {
    const locked = await api.registerAgency('locked');
    await turnOn(locked);
    const url = `/system-admin/agencies/${locked.user.agencyId}/admins/${locked.user.id}/two-factor/reset`;

    const agencies = await api.get('/system-admin/agencies', platform.token);
    const row = agencies.json.find((agency: { id: string }) => agency.id === locked.user.agencyId);
    expect(row.users[0].twoFactorEnabledAt).toBeTruthy();
    expect(JSON.stringify(agencies.json)).not.toMatch(/twoFactorSecret|password/);

    // Support acting as the agency cannot change it.
    const support = await api.post(`/system-admin/agencies/${locked.user.agencyId}/impersonate`, platform.token);
    expect((await api.post('/auth/two-factor/setup', support.json.access_token, { password: PASSWORD })).status).toBe(403);

    expect((await api.post(url, admin.token)).status).toBe(403);
    expect((await api.post(`/system-admin/agencies/${admin.user.agencyId}/admins/${locked.user.id}/two-factor/reset`, platform.token)).status).toBe(404);
    expect((await api.post(url, platform.token)).status).toBe(204);
    expect((await api.post(url, platform.token)).status).toBe(409);

    expect((await logged(locked, 'إيقاف التحقق بخطوتين')).details).toContain(platform.user.email);
    expect((await api.login(locked.user.email)).json.access_token).toBeTruthy();
  });
});
