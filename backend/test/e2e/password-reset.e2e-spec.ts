/**
 * "Forgot password" (phase 1, piece 6): a link by email, valid 30 minutes,
 * once, for any account. The API runs without SMTP_URL here, so each email
 * is written as a file in a folder read like a mailbox.
 */
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Api, PASSWORD, refreshCookieOf, secondsAgo, Session, eventually, startApi, uniqueTag } from './support/api.js';

const APP_URL = 'http://app.test';
const outbox = mkdtempSync(join(tmpdir(), 'elnouzalaa-mail-'));

let api: Api;
let admin: Session;

beforeAll(async () => {
  api = await startApi({ SMTP_URL: '', MAIL_OUTBOX_DIR: outbox, APP_URL });
  admin = await api.registerAgency('reset');
});
afterAll(async () => {
  await api?.stop();
  rmSync(outbox, { recursive: true, force: true });
});

interface Sent {
  to: string;
  subject: string;
  text: string;
  html: string;
}

/** The emails sent to one address, oldest first. */
const mailbox = (address: string): Sent[] =>
  readdirSync(outbox)
    .sort()
    .map((file) => JSON.parse(readFileSync(join(outbox, file), 'utf8')) as Sent)
    .filter((email) => email.to === address);

/** Waits for the n-th email to an address: emails leave after the answer. */
const nthEmail = (address: string, n: number) =>
  eventually(() => {
    const emails = mailbox(address);
    expect(emails.length).toBeGreaterThanOrEqual(n);
    return emails[n - 1];
  });

/** The secret of the link in an email (after "#"). */
const tokenOf = (email: Sent) => {
  const match = /http:\/\/app\.test\/reset-password#([\w-]{40,})/.exec(email.text);
  expect(match, email.text).not.toBeNull();
  return match![1];
};

const ask = (email: string, language = 'ar') =>
  fetch(`${api.base}/auth/password-reset`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Accept-Language': language },
    body: JSON.stringify({ email }),
  });
const confirm = (token: string, password: string) => api.post('/auth/password-reset/confirm', null, { token, password });

it('answers the same for any address, and only an active account gets an email', async () => {
  expect((await api.get('/auth/password-reset')).json).toEqual({ available: true });

  const leaver = await api.addStaff(admin, 'employee', null);
  expect((await api.del(`/settings/users/${leaver.user.id}`, admin.token)).status).toBe(200);
  const unknown = `nobody-${uniqueTag()}@example.invalid`;
  for (const address of [unknown, leaver.user.email, admin.user.email]) {
    const res = await ask(address);
    expect(res.status).toBe(204);
    expect(await res.text()).toBe('');
  }

  const email = await nthEmail(admin.user.email, 1);
  expect(email.subject).toBe('إعادة تعيين كلمة المرور – منصة النزلاء');
  expect(email.html).toContain(`href="${APP_URL}/reset-password#${tokenOf(email)}"`);
  // The requests were handled in order: the earlier ones are done, and sent nothing.
  expect(mailbox(unknown)).toEqual([]);
  expect(mailbox(leaver.user.email)).toEqual([]);
});

it('the link sets a new password once, ends every sign-in, is logged, and a notice follows', async () => {
  const person = await api.addStaff(admin, 'employee', null);
  const signedIn = await api.login(person.user.email);
  const cookie = refreshCookieOf(signedIn.headers.get('set-cookie'))!;
  // The account has a saved language: the emails use it, not the page's.
  expect((await api.patch('/auth/language', person.token, { language: 'fr' })).status).toBe(204);

  await ask(person.user.email, 'ar');
  const email = await nthEmail(person.user.email, 1);
  expect(email.subject).toBe('Réinitialisation du mot de passe – Plateforme Elnouzalaa');

  const token = tokenOf(email);
  expect((await confirm(token, 'a-new-password')).status).toBe(204);

  expect((await api.login(person.user.email)).status).toBe(401);
  expect((await api.login(person.user.email, 'a-new-password')).status).toBe(200);
  expect((await api.cookieCall('/auth/refresh', cookie)).status).toBe(401);

  // Once only.
  const again = await confirm(token, 'another-password');
  expect(again.status).toBe(400);
  expect(again.json.message).toBe('هذا الرابط لم يعد صالحاً: انتهت مدته أو استُعمل من قبل. اطلب رابطاً جديداً.');

  const notice = await nthEmail(person.user.email, 2);
  expect(notice.subject).toBe('Mot de passe changé – Plateforme Elnouzalaa');
  expect(notice.text).not.toContain('reset-password');

  await eventually(async () => {
    const items: { action: string; userId: string }[] = (await api.get('/activity', admin.token)).json.items;
    expect(items.some((item) => item.action === 'إعادة تعيين كلمة المرور' && item.userId === person.user.id)).toBe(true);
  });
});

it('a new request replaces the earlier link, and a link expires', async () => {
  const person = await api.addStaff(admin, 'employee', null);
  await ask(person.user.email);
  const first = tokenOf(await nthEmail(person.user.email, 1));
  await ask(person.user.email);
  const second = tokenOf(await nthEmail(person.user.email, 2));

  expect((await confirm(first, 'a-new-password')).status).toBe(400);

  await api.db.query(`UPDATE "PasswordResetToken" SET "expiresAt" = $2 WHERE "userId" = $1`, [person.user.id, secondsAgo(60)]);
  expect((await confirm(second, 'a-new-password')).status).toBe(400);
  expect((await api.login(person.user.email, PASSWORD)).status).toBe(200);
});

it('a password changed another way makes a pending link useless', async () => {
  const person = await api.addStaff(admin, 'employee', null);
  await ask(person.user.email);
  const token = tokenOf(await nthEmail(person.user.email, 1));

  const changed = await api.patch(`/settings/users/${person.user.id}`, admin.token, { password: 'set-by-the-admin' });
  expect(changed.status).toBe(200);
  expect((await confirm(token, 'a-new-password')).status).toBe(400);
});

it('refuses a made-up link and a weak password, and limits requests per address', async () => {
  expect((await confirm('x'.repeat(43), 'a-new-password')).status).toBe(400);
  expect((await confirm('x'.repeat(43), 'short')).status).toBe(400);

  const address = `flood-${uniqueTag()}@example.invalid`;
  for (let i = 0; i < 3; i++) expect((await ask(address)).status).toBe(204);
  expect((await ask(address)).status).toBe(429);
});

it('is off in production until an email service is set up', async () => {
  const production = await startApi({ NODE_ENV: 'production', TWO_FACTOR_KEY: 'k'.repeat(48), SMTP_URL: '' });
  try {
    expect((await production.get('/auth/password-reset')).json).toEqual({ available: false });
    const res = await production.post('/auth/password-reset', null, { email: admin.user.email });
    expect(res.status).toBe(503);
    expect(res.json.message).toBe('إعادة تعيين كلمة المرور بالبريد الإلكتروني غير متاحة بعد. اطلب من مدير وكالتك إعادة تعيينها من صفحة الإعدادات.');
  } finally {
    await production.stop();
  }
});
