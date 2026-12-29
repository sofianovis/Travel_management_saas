/**
 * Authentication and session rules (audit S1–S9, roadmap step 6):
 * security headers, sign-in, forged claims, live role/branch changes,
 * deactivation, agency suspension, impersonation and rate limits.
 */
import { Api, claimsOf, forgeToken, Session, startApi, uniqueTag } from './support/api.js';

let api: Api;
let platform: Session; // agency A's admin, promoted to platform admin in the DB
let adminB: Session;
let branchB1: string;
let branchB2: string;

beforeAll(async () => {
  api = await startApi();
  platform = await api.registerAgency('a');
  await api.makePlatformAdmin(platform);
  adminB = await api.registerAgency('b');
  branchB1 = adminB.user.branchId!;
  // With one branch there is nothing to tell apart: it is not named.
  expect((await api.get('/auth/me', adminB.token)).json.branchName).toBeNull();
  branchB2 = await api.addBranch(adminB);
});
afterAll(() => api?.stop());

describe('HTTP hardening', () => {
  it('sets security headers and hides the framework', async () => {
    const res = await api.get('/health/live');
    expect(res.status).toBe(200);
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('x-frame-options')).toBeTruthy();
    expect(res.headers.get('strict-transport-security')).toBeTruthy();
    expect(res.headers.get('x-powered-by')).toBeNull();
  });

  it('requires a token everywhere except public routes', async () => {
    expect((await api.get('/bookings')).status).toBe(401);
    expect((await api.get('/bookings', 'not-a-token')).status).toBe(401);
  });
});

describe('sign-in', () => {
  it('gives the same 401 for a wrong password and an unknown email', async () => {
    const wrong = await api.login(adminB.user.email, 'wrong-password');
    const unknown = await api.login(`nobody-${uniqueTag()}@example.invalid`);
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.json.message).toBe(unknown.json.message);
  });

  it('never returns the password hash', async () => {
    const res = await api.login(adminB.user.email);
    expect(res.status).toBe(200);
    expect(JSON.stringify(res.json)).not.toMatch(/password/i);
  });
});

describe('tokens are not trusted for role or branch', () => {
  it('ignores a validly signed token that claims platform admin', async () => {
    const forged = forgeToken({ sub: adminB.user.id, email: adminB.user.email, role: 'superadmin', isSystemAdmin: true, agencyId: adminB.user.agencyId });
    expect((await api.get('/system-admin/agencies', forged)).status).toBe(403);
    expect((await api.get('/system-admin/agencies', platform.token)).status).toBe(200);
  });

  it('applies branch and role changes to an existing token at once', async () => {
    const emp = await api.addStaff(adminB, 'employee', branchB1);

    await api.patch(`/settings/users/${emp.user.id}`, adminB.token, { branchId: branchB2 });
    const booking = await api.post('/bookings', emp.token, { customerName: 'عميل', type: 'flight', amount: 100 });
    expect(booking.json.branchId).toBe(branchB2);

    await api.patch(`/settings/users/${emp.user.id}`, adminB.token, { role: 'admin' });
    expect((await api.get('/settings/users', emp.token)).status).toBe(200);
    await api.patch(`/settings/users/${emp.user.id}`, adminB.token, { role: 'employee' });
    expect((await api.get('/settings/users', emp.token)).status).toBe(403);
  });

  it('ends the session of a deactivated user at once', async () => {
    const emp = await api.addStaff(adminB, 'employee', branchB1);
    const removed = await api.del(`/settings/users/${emp.user.id}`, adminB.token);
    expect(removed.status).toBe(200);
    expect(removed.json).not.toHaveProperty('password');
    expect((await api.get('/bookings', emp.token)).status).toBe(401);
    expect((await api.login(emp.user.email)).status).toBe(401);
  });
});

describe('GET /auth/me', () => {
  it('needs a session', async () => {
    expect((await api.get('/auth/me')).status).toBe(401);
  });

  it('returns the user as stored now, without the password', async () => {
    const emp = await api.addStaff(adminB, 'employee', branchB1);
    await api.patch(`/settings/users/${emp.user.id}`, adminB.token, { role: 'branch_manager', branchId: branchB2 });
    const me = await api.get('/auth/me', emp.token);
    expect(me.status).toBe(200);
    expect(me.json).toMatchObject({ id: emp.user.id, role: 'branch_manager', branchId: branchB2, branchName: expect.any(String), isSystemAdmin: false, impersonated: false });
    expect(JSON.stringify(me.json)).not.toMatch(/password/i);
  });
});

describe('PATCH /auth/language', () => {
  it('is empty until chosen, then follows the user to every sign-in', async () => {
    const emp = await api.addStaff(adminB, 'employee', branchB1);
    expect((await api.get('/auth/me', emp.token)).json.language).toBeNull();

    expect((await api.patch('/auth/language', emp.token, { language: 'fr' })).status).toBe(204);
    expect((await api.get('/auth/me', emp.token)).json.language).toBe('fr');
    expect((await api.login(emp.user.email)).json.user.language).toBe('fr');
    // Only the caller's own.
    expect((await api.get('/auth/me', adminB.token)).json.language).toBeNull();
  });

  it('refuses other languages and visitors', async () => {
    expect((await api.patch('/auth/language', adminB.token, { language: 'en' })).status).toBe(400);
    expect((await api.patch('/auth/language', adminB.token, {})).status).toBe(400);
    expect((await api.patch('/auth/language', '', { language: 'fr' })).status).toBe(401);
  });

  it('support cannot change the language of the user it acts as', async () => {
    const support = await api.post(`/system-admin/agencies/${adminB.user.agencyId}/impersonate`, platform.token);
    expect((await api.patch('/auth/language', support.json.access_token, { language: 'fr' })).status).toBe(403);
    expect((await api.get('/auth/me', adminB.token)).json.language).toBeNull();
  });
});

describe('agency suspension', () => {
  it('ends every session, blocks sign-in and impersonation, and recovers on reactivation', async () => {
    const agency = adminB.user.agencyId;
    await api.patch(`/system-admin/agencies/${agency}/status`, platform.token, { isActive: false });

    expect((await api.get('/bookings', adminB.token)).status).toBe(401);
    expect((await api.login(adminB.user.email)).status).toBe(403);
    expect((await api.post(`/system-admin/agencies/${agency}/impersonate`, platform.token)).status).toBe(409);

    await api.patch(`/system-admin/agencies/${agency}/status`, platform.token, { isActive: true });
    expect((await api.get('/bookings', adminB.token)).status).toBe(200);
  });
});

describe('impersonation', () => {
  it('issues a marked one-hour token and records it in the agency activity log', async () => {
    const res = await api.post(`/system-admin/agencies/${adminB.user.agencyId}/impersonate`, platform.token);
    expect(res.status).toBe(201);
    const claims = claimsOf(res.json.access_token);
    expect(claims.impersonatedBy).toBe(platform.user.id);
    expect(claims.exp - claims.iat).toBe(3600);
    expect((await api.get('/bookings', res.json.access_token)).status).toBe(200);
    expect((await api.get('/auth/me', res.json.access_token)).json.impersonated).toBe(true);

    const feed = (await api.get('/activity', adminB.token)).json.items as Array<{ action: string }>;
    expect(feed.map((e) => e.action)).toContain('دخول الدعم الفني');
  });

  it('is refused to agency admins', async () => {
    expect((await api.post(`/system-admin/agencies/${platform.user.agencyId}/impersonate`, adminB.token)).status).toBe(403);
  });
});

// Last: these lock this IP on this API process.
describe('rate limits', () => {
  it('allows 10 tries on one account, then answers 429 in Arabic', async () => {
    const victim = `victim-${uniqueTag()}@example.invalid`;
    const statuses: number[] = [];
    for (let i = 0; i < 10; i++) statuses.push((await api.login(victim, `guess-${i}`)).status);
    expect(statuses.every((s) => s === 401)).toBe(true);

    const limited = await api.login(victim, 'guess-x');
    expect(limited.status).toBe(429);
    expect(limited.json.message).toMatch(/[؀-ۿ]/);
    expect(limited.json.message).not.toMatch(/[a-z]{4,}/);
    // It says how long to wait: 15 minutes, counted from the last try.
    expect(limited.json.message).toContain('بعد 15 دقيقة');

    // Another account from the same IP is not locked out.
    expect((await api.login(platform.user.email)).status).toBe(200);
  });

  it('allows 5 sign-ups per hour from one IP', async () => {
    // Two were used in beforeAll.
    for (let i = 0; i < 3; i++) await api.registerAgency(`extra${i}`);
    const sixth = await api.post('/auth/register', null, {
      agencyName: 'وكالة', subdomain: `e2e-sixth-${uniqueTag()}`, adminName: 'مدير',
      email: `sixth-${uniqueTag()}@example.invalid`, password: 'longenough',
    });
    expect(sixth.status).toBe(429);
  });
});
