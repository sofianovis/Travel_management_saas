/**
 * Many customers at once (phase 2, piece 1, step C): the lines of a passport
 * ZIP or an Excel file, already checked on the page, are saved one by one with
 * the rules of the customer form. A wrong line is refused alone, nobody is
 * entered twice, and only people with the 'list.import' right may do it.
 */
import { readFileSync } from 'node:fs';
import { Api, Session, startApi } from './support/api.js';

let api: Api;
let admin: Session;
let other: Session;
let manager: Session;
let employee: Session;

beforeAll(async () => {
  api = await startApi();
  admin = await api.registerAgency('import');
  other = await api.registerAgency('import-b');
  manager = await api.addStaff(admin, 'branch_manager', admin.user.branchId);
  employee = await api.addStaff(admin, 'employee', admin.user.branchId);
});
afterAll(() => api?.stop());

const save = (session: Session | null, rows: unknown, source: unknown = 'excel') => api.post('/customers/import', session?.token ?? null, { source, rows });
const check = (session: Session, rows: unknown) => api.post('/customers/import/check', session.token, { rows });
const total = async (session: Session) => (await api.get('/customers/stats', session.token)).json.total;

describe('who may import', () => {
  it('admins and branch managers; an employee only when given the right', async () => {
    expect((await save(null, [{ name: 'x' }])).status).toBe(401);
    for (const res of [await save(employee, [{ name: 'لا يحفظ' }]), await check(employee, [{ name: 'لا يحفظ' }])]) {
      expect(res.status).toBe(403);
      expect(res.json.message).toContain('استيراد القوائم');
    }
    expect((await check(manager, [{ name: 'سؤال' }])).status).toBe(200);
    expect(await total(admin)).toBe(0);
  });

  it('the admin can tick the right for one employee', async () => {
    expect((await api.patch(`/settings/users/${employee.user.id}`, admin.token, { rights: ['booking.cost', 'list.import'] })).status).toBe(200);
    expect((await check(employee, [{ name: 'سؤال' }])).status).toBe(200);
  });
});

describe('saving the lines', () => {
  it('saves the good ones, and says why each of the others was refused', async () => {
    const res = await save(manager, [
      { name: 'كريم بن علي', firstName: 'كريم', lastName: 'بن علي', passport: 'ab 100-001', dateOfBirth: '1980-01-21', phone: '0550112233' },
      { name: '' },
      { name: 'تاريخ خاطئ', dateOfBirth: '1980-02-31' },
      { name: 'نفس الجواز', passport: 'AB100001' },
      { name: 'SALIMA HADDAD', nameLatin: 'SALIMA HADDAD', nin: '109988776655443322' },
    ]);
    expect(res.status).toBe(200);
    expect(res.json.rows.map((row: { status: string }) => row.status)).toEqual(['created', 'refused', 'refused', 'refused', 'created']);
    const [karim, noName, badDate, taken] = res.json.rows;
    expect(noName.message).toContain('اسم العميل');
    expect(badDate.message).toContain('التاريخ');
    expect(taken.duplicate).toEqual({ field: 'passport', id: karim.customer.id, name: 'كريم بن علي' });

    const stored = (await api.get(`/customers/${karim.customer.id}`, admin.token)).json;
    expect(stored).toMatchObject({ passport: 'AB100001', dateOfBirth: '1980-01-21', type: 'Regular', branchId: admin.user.branchId });
    expect(await total(admin)).toBe(2);
  });

  it('never writes a field the form does not have', async () => {
    const res = await save(manager, [{ name: 'حقول زائدة', agencyId: other.user.agencyId, joined: '2000-01-01T00:00:00Z' }]);
    const stored = (await api.get(`/customers/${res.json.rows[0].customer.id}`, admin.token)).json;
    expect(stored.agencyId).toBe(admin.user.agencyId);
    expect(stored.joined).not.toContain('2000');
    expect(await total(other)).toBe(0);
  });

  it('keeps the passport photo with its customer', async () => {
    const form = new FormData();
    form.append('purpose', 'customer_passport');
    form.append('file', new Blob([new Uint8Array(readFileSync(new URL('../fixtures/passports/tilted.jpg', import.meta.url)))]), 'p.jpg');
    const upload = await fetch(api.base + '/files', { method: 'POST', headers: { Authorization: `Bearer ${manager.token}` }, body: form });
    const { id: passportFileId } = (await upload.json()) as { id: string };
    const rows = (await save(manager, [
      { name: 'ZINEB GUERROUDJ', passport: '840926256', passportFileId },
      { name: 'نفس الصورة', passportFileId },
    ], 'passports')).json.rows;
    // One photo belongs to one person.
    expect(rows.map((row: { status: string }) => row.status)).toEqual(['created', 'refused']);
    expect((await api.get(`/customers/${rows[0].customer.id}`, admin.token)).json.passportFile).toMatchObject({ id: passportFileId });
  });

  it('writes one line in the activity log for the whole list', async () => {
    const entries = async () =>
      (await api.get('/activity?pageSize=50', admin.token)).json.items.filter((e: { action: string }) => e.action === 'استيراد عملاء');
    const before = (await entries()).length;
    await save(manager, [{ name: 'أول' }, { name: 'ثان' }, { name: '' }]);
    // Written without waiting: give it a moment.
    await vi.waitFor(async () => expect(await entries()).toHaveLength(before + 1), { timeout: 5000, interval: 200 });
    expect((await entries())[0].details).toContain('ملف Excel: 2');
  });

  it('refuses a list that is empty, too long, not a list, or from nowhere', async () => {
    for (const rows of [[], Array.from({ length: 101 }, () => ({ name: 'كثير' })), 'نص', ['نص']]) {
      expect((await save(manager, rows)).status).toBe(400);
    }
    expect((await save(manager, [{ name: 'مصدر' }], 'word')).status).toBe(400);
  });

  it('takes a full list of 100 lines', async () => {
    const before = await total(admin);
    const rows = Array.from({ length: 100 }, (_, i) => ({
      name: `معتمر رقم ${i}`, nameLatin: `PILGRIM NUMBER ${i}`, passport: `Q${100000 + i}`, dateOfBirth: '1970-01-01', phone: '0550000000',
    }));
    const res = await save(manager, rows);
    expect(res.json.rows.every((row: { status: string }) => row.status === 'created')).toBe(true);
    expect(await total(admin)).toBe(before + 100);
  });
});

describe('checking the lines before saving', () => {
  it('names the customer who holds a number, or who looks like the same person', async () => {
    const res = await check(manager, [
      { name: 'أيّ اسم', passport: 'ab-100 001' },
      { nameLatin: 'someone', nin: '109988 776655 443322' },
      // A renewed passport: another number, the same name and birth date.
      { name: 'كريم بن علي', passport: 'NEW200002', dateOfBirth: '1980-01-21' },
      { name: 'كريم بن علي', dateOfBirth: '1999-09-09' },
      { nameLatin: 'Haddad Salima' },
      { name: 'شخص جديد', passport: 'NEW300003' },
    ]);
    expect(res.status).toBe(200);
    const [passport, nin, renewed, namesake, , unknown] = res.json.rows;
    expect(passport).toEqual({ holder: { field: 'passport', id: expect.any(String), name: 'كريم بن علي' }, similar: null });
    expect(nin.holder).toMatchObject({ field: 'nin', name: 'SALIMA HADDAD' });
    expect(renewed).toEqual({ holder: null, similar: { id: passport.holder.id, name: 'كريم بن علي', passport: 'AB100001', dateOfBirth: '1980-01-21' } });
    expect(namesake).toEqual({ holder: null, similar: null });
    expect(unknown).toEqual({ holder: null, similar: null });
  });

  it('never tells about another agency’s customers', async () => {
    const res = await check(other, [{ name: 'كريم بن علي', passport: 'AB100001', dateOfBirth: '1980-01-21' }]);
    expect(res.json.rows).toEqual([{ holder: null, similar: null }]);
  });
});
