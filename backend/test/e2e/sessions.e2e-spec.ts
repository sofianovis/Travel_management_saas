/**
 * Cookie sessions (roadmap step 12): short access tokens, a rotating
 * refresh token in an httpOnly cookie, theft detection, sign-out and
 * revocation on password change or deactivation.
 */
import { Api, claimsOf, PASSWORD, refreshCookieOf, secondsAgo, Session, startApi, uniqueTag } from './support/api.js';

/** Short grace so the reuse test does not wait 30 s. */
const GRACE_SECONDS = 2;
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

let api: Api;
let admin: Session;

beforeAll(async () => {
  api = await startApi({ JWT_EXPIRES_IN: '15m', REFRESH_REUSE_GRACE_SECONDS: String(GRACE_SECONDS) });
  admin = await api.registerAgency('sessions');
});
afterAll(() => api?.stop());

/**
 * A new staff account signed in once: returns the sign-in reply and the
 * refresh token from its cookie. A fresh account per test keeps each one
 * under the per-account sign-in limit (10 per 15 minutes).
 */
async function signIn() {
  const email = `staff-${uniqueTag()}@example.invalid`;
  const created = await api.post('/settings/users', admin.token, { name: 'موظف', email, password: PASSWORD, role: 'employee', branchId: admin.user.branchId });
  expect(created.status).toBe(201);
  const res = await api.login(email);
  expect(res.status).toBe(200);
  const cookie = refreshCookieOf(res.headers.get('set-cookie'));
  expect(cookie).toBeTruthy();
  return { res, cookie: cookie!, user: res.json.user as Session['user'] };
}

describe('sign-in', () => {
  it('sets an httpOnly, SameSite=Strict refresh cookie limited to the auth path', async () => {
    const { res } = await signIn();
    const setCookie = res.headers.get('set-cookie')!;
    expect(setCookie).toMatch(/HttpOnly/i);
    expect(setCookie).toMatch(/SameSite=Strict/i);
    expect(setCookie).toMatch(/Path=\/api\/auth/);
    expect(setCookie).toMatch(/Expires=/);
    // The refresh token never appears in the JSON body.
    expect(JSON.stringify(res.json)).not.toContain(refreshCookieOf(setCookie)!);
  });

  it('issues a 15-minute access token', async () => {
    const { res } = await signIn();
    const claims = claimsOf(res.json.access_token);
    expect(claims.exp - claims.iat).toBe(15 * 60);
  });

  it('registration also starts a cookie session', async () => {
    // registerAgency succeeded in beforeAll; check a fresh one sets the cookie.
    const res = await api.post('/auth/register', null, {
      agencyName: 'وكالة', subdomain: `e2e-cookie-${Date.now()}`, adminName: 'مدير',
      email: `cookie-${Date.now()}@example.invalid`, password: PASSWORD,
    });
    expect(res.status).toBe(201);
    expect(refreshCookieOf(res.headers.get('set-cookie'))).toBeTruthy();
  });
});

describe('POST /auth/refresh', () => {
  it('exchanges the cookie for a new access token and a new cookie', async () => {
    const { cookie, user } = await signIn();
    const refreshed = await api.cookieCall('/auth/refresh', cookie);
    expect(refreshed.status).toBe(200);
    expect(refreshed.json.user).toMatchObject({ id: user.id });
    expect((await api.get('/auth/me', refreshed.json.access_token)).status).toBe(200);
    expect(refreshed.cookie).toBeTruthy();
    expect(refreshed.cookie).not.toBe(cookie);
  });

  it('needs the anti-CSRF header', async () => {
    const { cookie } = await signIn();
    expect((await api.cookieCall('/auth/refresh', cookie, false)).status).toBe(403);
    // Refused before use: the token still works.
    expect((await api.cookieCall('/auth/refresh', cookie)).status).toBe(200);
  });

  it('refuses a missing or unknown cookie, and clears it', async () => {
    expect((await api.cookieCall('/auth/refresh', null)).status).toBe(401);
    const unknown = await api.cookieCall('/auth/refresh', 'not-a-real-token');
    expect(unknown.status).toBe(401);
    expect(unknown.setCookie).toMatch(/elnouzalaa_rt=;/);
    expect(unknown.json.message).toMatch(/[؀-ۿ]/);
  });

  it('tolerates a replay within the grace period (two tabs), without a new cookie', async () => {
    const { cookie } = await signIn();
    const first = await api.cookieCall('/auth/refresh', cookie);
    const second = await api.cookieCall('/auth/refresh', cookie);
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(second.cookie).toBeUndefined();
    // The rotated token keeps the sign-in going.
    expect((await api.cookieCall('/auth/refresh', first.cookie!)).status).toBe(200);
  });

  it('detects reuse of a replaced token after the grace period and ends that sign-in', async () => {
    const { cookie: stolen, user } = await signIn();
    const otherDevice = refreshCookieOf((await api.login(user.email)).headers.get('set-cookie'))!;
    const legit = await api.cookieCall('/auth/refresh', stolen);
    expect(legit.status).toBe(200);

    await pause((GRACE_SECONDS + 1) * 1000);
    expect((await api.cookieCall('/auth/refresh', stolen)).status).toBe(401);
    // The whole family is revoked: the legitimate holder must sign in again too.
    expect((await api.cookieCall('/auth/refresh', legit.cookie!)).status).toBe(401);
    // Other sign-ins of the same user are not affected.
    expect((await api.cookieCall('/auth/refresh', otherDevice)).status).toBe(200);
  });

  it('refuses an expired token', async () => {
    const { cookie, user } = await signIn();
    await api.db.query(`UPDATE "RefreshToken" SET "expiresAt" = $2 WHERE "userId" = $1`, [user.id, secondsAgo(1)]);
    expect((await api.cookieCall('/auth/refresh', cookie)).status).toBe(401);
  });

  it('stores only a hash of the token', async () => {
    const { cookie } = await signIn();
    const { rows } = await api.db.query(`SELECT count(*)::int AS n FROM "RefreshToken" WHERE "tokenHash" = $1`, [cookie]);
    expect(rows[0].n).toBe(0);
  });
});

describe('POST /auth/logout', () => {
  it('revokes the refresh token and clears the cookie', async () => {
    const { cookie } = await signIn();
    const out = await api.cookieCall('/auth/logout', cookie);
    expect(out.status).toBe(204);
    expect(out.setCookie).toMatch(/elnouzalaa_rt=;/);
    expect((await api.cookieCall('/auth/refresh', cookie)).status).toBe(401);
  });

  it('needs the anti-CSRF header (no forced sign-out from another site)', async () => {
    const { cookie } = await signIn();
    expect((await api.cookieCall('/auth/logout', cookie, false)).status).toBe(403);
    expect((await api.cookieCall('/auth/refresh', cookie)).status).toBe(200);
  });

  it('succeeds without a cookie', async () => {
    expect((await api.cookieCall('/auth/logout', null)).status).toBe(204);
  });
});

describe('server-side revocation', () => {
  it('a new password ends every sign-in of that user', async () => {
    const { cookie, user } = await signIn();
    // A name change alone keeps the session.
    await api.patch(`/settings/users/${user.id}`, admin.token, { name: 'اسم جديد' });
    const still = await api.cookieCall('/auth/refresh', cookie);
    expect(still.status).toBe(200);

    await api.patch(`/settings/users/${user.id}`, admin.token, { password: 'another-password' });
    expect((await api.cookieCall('/auth/refresh', still.cookie!)).status).toBe(401);
  });

  it('deactivation ends every sign-in of that user', async () => {
    const { cookie, user } = await signIn();
    await api.del(`/settings/users/${user.id}`, admin.token);
    expect((await api.cookieCall('/auth/refresh', cookie)).status).toBe(401);
  });

  it('a suspended agency cannot renew', async () => {
    const other = await api.registerAgency('suspend');
    const cookie = refreshCookieOf((await api.login(other.user.email)).headers.get('set-cookie'))!;
    await api.db.query(`UPDATE "Agency" SET "isActive" = false WHERE id = $1`, [other.user.agencyId]);
    expect((await api.cookieCall('/auth/refresh', cookie)).status).toBe(401);
    await api.db.query(`UPDATE "Agency" SET "isActive" = true WHERE id = $1`, [other.user.agencyId]);
    // The refused sign-in stays revoked.
    expect((await api.cookieCall('/auth/refresh', cookie)).status).toBe(401);
  });
});
