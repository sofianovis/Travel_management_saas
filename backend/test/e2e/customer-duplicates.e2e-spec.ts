/**
 * No duplicate customers (phase 1, piece 2): in one agency a passport number
 * and a national number (NIN) belong to one customer only. Spaces, dashes,
 * lower case and Arabic-Indic digits do not hide a duplicate, customers
 * without numbers are still accepted, and the refusal names the customer who
 * already holds the number, so the page can open their file.
 */
import { Api, Session, startApi } from './support/api.js';

let api: Api;
let a: Session;
let b: Session;

beforeAll(async () => {
  api = await startApi();
  a = await api.registerAgency('dup-a');
  b = await api.registerAgency('dup-b');
});
afterAll(() => api?.stop());

const create = (session: Session, body: object) => api.post('/customers', session.token, { name: 'عميل', ...body });
const match = (session: Session, query: string) => api.get(`/customers/match?${query}`, session.token);

describe('one customer per passport and national number', () => {
  let karim: string;

  beforeAll(async () => {
    const res = await create(a, { name: 'كريم بن علي', passport: 'ab 123-456', nin: '1099 8877 6655 4433 22' });
    expect(res.status).toBe(201);
    karim = res.json.id;
  });

  it('stores the numbers in their clean form', async () => {
    const res = await api.get(`/customers/${karim}`, a.token);
    expect(res.json).toMatchObject({ passport: 'AB123456', nin: '109988776655443322' });
  });

  it.each([
    ['the same passport', { passport: 'AB123456' }, 'passport'],
    ['lower case and spaces', { passport: ' ab 12 34 56 ' }, 'passport'],
    ['dashes and dots', { passport: 'A-B.123/456' }, 'passport'],
    ['Arabic-Indic digits', { passport: 'AB١٢٣٤٥٦' }, 'passport'],
    ['the same NIN with spaces', { nin: '109988 776655 443322' }, 'nin'],
  ])('refuses %s, naming the customer who holds it', async (_label, body, field) => {
    const res = await create(a, { name: 'نسخة', ...body });
    expect(res.status).toBe(409);
    expect(res.json.duplicate).toEqual({ field, id: karim, name: 'كريم بن علي' });
    expect(res.json.message).toContain('كريم بن علي');
  });

  it('still accepts customers without a passport or national number', async () => {
    for (const body of [{}, { passport: '', nin: '' }, { passport: null, nin: null }, { passport: ' - ' }]) {
      expect((await create(a, body)).status).toBe(201);
    }
  });

  it('refuses characters that are not letters or digits instead of dropping them', async () => {
    const res = await create(a, { passport: 'N°77' });
    expect(res.status).toBe(400);
    expect(res.json.errors.map((e: { field: string }) => e.field)).toEqual(['passport']);
  });

  it('lets another agency hold the same numbers', async () => {
    expect((await create(b, { passport: 'AB123456', nin: '109988776655443322' })).status).toBe(201);
  });

  it('lets a customer keep their own numbers, but not take another one’s', async () => {
    expect((await api.patch(`/customers/${karim}`, a.token, { passport: 'ab123456', notes: 'تعديل' })).status).toBe(200);
    const other = (await create(a, { name: 'سليم', passport: 'ZZ9' })).json.id;
    const res = await api.patch(`/customers/${other}`, a.token, { passport: 'AB 123 456', notes: 'لن يحفظ' });
    expect(res.status).toBe(409);
    expect(res.json.duplicate).toMatchObject({ field: 'passport', id: karim });
    expect((await api.get(`/customers/${other}`, a.token)).json).toMatchObject({ passport: 'ZZ9', notes: null });
  });

  it('answers in French when asked', async () => {
    const res = await fetch(`${api.base}/customers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${a.token}`, 'Accept-Language': 'fr' },
      body: JSON.stringify({ name: 'Copie', passport: 'AB123456' }),
    });
    expect(res.status).toBe(409);
    expect((await res.json()).message).toBe('Le numéro de passeport AB123456 figure déjà dans la fiche de كريم بن علي');
  });

  it('two saves at the same moment: one is refused with a clear answer, never an error 500', async () => {
    const replies = await Promise.all([1, 2, 3].map(() => create(a, { name: 'سباق', passport: 'RACE1' })));
    expect(replies.map((r) => r.status).sort()).toEqual([201, 409, 409]);
    for (const r of replies.filter((r) => r.status === 409)) expect(r.json.duplicate).toMatchObject({ field: 'passport' });
  });

  it('finds a customer by a number typed with spaces or in lower case', async () => {
    const res = await api.get('/customers?search=ab%20123-456', a.token);
    expect(res.json.items.map((c: { id: string }) => c.id)).toEqual([karim]);
  });
});

describe('the check while typing', () => {
  let holder: string;

  beforeAll(async () => {
    holder = (await create(a, { name: 'حامل الرقم', passport: 'CHK1', nin: '555' })).json.id;
  });

  it('names who already holds each number, cleaned like a save', async () => {
    const res = await match(a, 'passport=chk%201&nin=5-5-5');
    expect(res.status).toBe(200);
    expect(res.json).toEqual({ passport: { id: holder, name: 'حامل الرقم' }, nin: { id: holder, name: 'حامل الرقم' }, similar: [] });
  });

  it('leaves out the customer being edited, unknown numbers and other agencies', async () => {
    expect((await match(a, `passport=CHK1&except=${holder}`)).json).toEqual({ passport: null, nin: null, similar: [] });
    expect((await match(a, 'passport=NOBODY')).json).toEqual({ passport: null, nin: null, similar: [] });
    expect((await match(b, 'passport=CHK1&nin=555')).json).toEqual({ passport: null, nin: null, similar: [] });
  });

  it('needs a signed-in user', async () => {
    expect((await api.get('/customers/match?passport=CHK1', null)).status).toBe(401);
  });
});

describe('the database refuses too', () => {
  const insert = (agencyId: string, passport: string | null, nin: string | null = null) =>
    api.db.query(`INSERT INTO "Customer" (id, "agencyId", name, passport, nin) VALUES (gen_random_uuid(), $1, 'مباشر', $2, $3)`, [agencyId, passport, nin]);

  it('a second customer with the same number, written straight in the database', async () => {
    await expect(insert(a.user.agencyId, 'AB123456')).rejects.toThrow(/Customer_agencyId_passport_key/);
    await expect(insert(a.user.agencyId, null, '109988776655443322')).rejects.toThrow(/Customer_agencyId_nin_key/);
  });

  it('a number that is not in its clean form', async () => {
    await expect(insert(a.user.agencyId, 'ab 123')).rejects.toThrow(/Customer_passport_check/);
    await expect(insert(a.user.agencyId, null, '')).rejects.toThrow(/Customer_nin_check/);
  });
});
