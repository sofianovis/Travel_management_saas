/**
 * The API answers in the language of the page that asks (roadmap step 16):
 * refusals, the activity log and the notes of automatic payments.
 */
import { eventually, startApi, type Api, type Session } from './support/api.js';

let api: Api;
let admin: Session;
const ARABIC = /[\u0600-\u06ff]/;
const ask = async (method: string, path: string, language: string, body?: unknown, token: string | null = admin.token) => {
  const res = await fetch(api.base + path, {
    method,
    headers: { 'Content-Type': 'application/json', 'Accept-Language': language, ...(token && { Authorization: `Bearer ${token}` }) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, json: await res.json() };
};

beforeAll(async () => {
  api = await startApi();
  admin = await api.registerAgency('language');
});
afterAll(() => api?.stop());

it('refuses in the language asked for, before and after sign-in', async () => {
  const wrong = { email: admin.user.email, password: 'not-the-password' };
  expect((await ask('POST', '/auth/login', 'fr', wrong, null)).json.message).toBe('Adresse e-mail ou mot de passe incorrect');
  expect((await ask('POST', '/auth/login', 'en-US,en;q=0.9', wrong, null)).json.message).toBe('البريد الإلكتروني أو كلمة المرور غير صحيحة');
  expect((await ask('GET', '/customers/6f1c2b7e-8a4d-4c1e-9b2a-6d5e4f3a2b1c', 'fr')).json.message).toBe('Client introuvable');
  // Refused by a guard: the language is known before the sign-in is checked.
  expect((await ask('GET', '/system-admin/agencies', 'fr')).json.message).toMatch(/administrateur de la plateforme/);

  const invalid = await ask('POST', '/bookings', 'fr', { customerName: '', type: 'boat', amount: -1 });
  expect(invalid.status).toBe(400);
  expect(invalid.json.errors).toContainEqual({ field: 'amount', message: 'Prix\u00a0: ne peut pas être négatif' });
  expect(invalid.json.message).not.toMatch(ARABIC);
});

it('refuses an upload in French', async () => {
  const form = new FormData();
  form.append('file', new Blob([new Uint8Array(6 * 1024 * 1024)]), 'big.jpg');
  form.append('purpose', 'customer_photo');
  const res = await fetch(api.base + '/files', { method: 'POST', headers: { 'Accept-Language': 'fr', Authorization: `Bearer ${admin.token}` }, body: form });
  expect([res.status, (await res.json()).message]).toEqual([413, 'Le fichier dépasse 5 Mo']);
});

it('each colleague reads the log and automatic notes in their own language', async () => {
  const booking = (await ask('POST', '/bookings', 'fr', { customerName: 'Amine', type: 'flight', amount: 900, paidAmount: 900, paymentMethod: 'Cash' })).json;

  const entry = (await ask('GET', '/finance?page=1&pageSize=5', 'ar')).json.items[0];
  expect(entry).toMatchObject({ notes: 'دفعة حجز تلقائية: Amine - طيران', notesFr: 'Paiement de réservation\u00a0: Amine - Vol' });
  expect((await ask('GET', '/finance?page=1&pageSize=5&search=Paiement', 'ar')).json.total).toBe(1);

  // Cancelling a booking is recorded, with what went back to the customer and what the
  // supplier kept (nothing: the booking was still pending).
  expect((await ask('POST', `/bookings/${booking.id}/cancel`, 'ar', { refundAmount: 900 })).status).toBe(200);
  const details = async (language: string) => (await ask('GET', '/activity?page=1&pageSize=5', language)).json.items[0];
  await eventually(async () => expect((await details('ar')).action).toBe('إلغاء حجز'));
  expect((await details('fr')).details).toBe(`Réservation ${booking.reference} annulée (Amine), remboursé\u00a0: 900 DA, retenu par le fournisseur\u00a0: 0 DA`);
  expect((await details('ar')).details).toBe(`تم إلغاء الحجز ${booking.reference} (Amine)، المسترجع: 900 د.ج، احتفظ المورد بـ 0 د.ج`);
  expect(await details('fr')).not.toHaveProperty('detailsFr');

  // Entries from before French existed stay as they were written.
  await api.db.query('UPDATE "ActivityLog" SET "detailsFr" = NULL WHERE "agencyId" = $1', [admin.user.agencyId]);
  expect((await details('fr')).details).toMatch(ARABIC);
});
