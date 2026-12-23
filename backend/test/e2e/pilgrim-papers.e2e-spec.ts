/**
 * Pilgrim file, papers and identity (phase 2, piece 4, step A): family names,
 * a relative to call, a passport being renewed, the meningitis vaccine and its
 * certificate, on the customer file and on the programme's list.
 */
import { Api, Session, startApi } from './support/api.js';

const PDF = Buffer.from('%PDF-1.7\n1 0 obj << >> endobj\ntrailer << >>\n%%EOF\n');

let api: Api;
let a: Session;
let b: Session;

async function upload(session: Session, purpose = 'customer_vaccine', name = 'carnet.pdf'): Promise<string> {
  const form = new FormData();
  form.append('purpose', purpose);
  form.append('file', new Blob([new Uint8Array(PDF)]), name);
  const res = await fetch(api.base + '/files', { method: 'POST', headers: { Authorization: `Bearer ${session.token}` }, body: form });
  expect(res.status).toBe(201);
  return ((await res.json()) as { id: string }).id;
}
const download = async (session: Session, id: string) =>
  (await fetch(`${api.base}/files/${id}`, { headers: { Authorization: `Bearer ${session.token}` } })).status;
const rowExists = async (id: string) => (await api.db.query('SELECT 1 FROM "StoredFile" WHERE id = $1', [id])).rowCount === 1;
const newCustomer = (over: object = {}) => api.post('/customers', a.token, { name: 'أمينة بن علي', ...over });

const PAPERS = {
  fatherName: 'محمد', fatherNameLatin: 'MOHAMED', grandfatherName: 'أحمد', grandfatherNameLatin: 'AHMED',
  profession: 'معلمة', commune: 'باب الزوار', contactName: 'كريم بن علي', contactPhone: '0550 11 22 33',
  passportRenewing: true, passportExpected: '2027-01-15', meningitisDate: '2026-10-01', meningitisType: 'conjugate',
};

beforeAll(async () => {
  api = await startApi();
  a = await api.registerAgency('papers');
  b = await api.registerAgency('papers-b');
});
afterAll(() => api?.stop());

describe('papers and identity of a customer', () => {
  it('are stored, sent back as dates without a time, and cleared by a blank', async () => {
    const created = await newCustomer(PAPERS);
    expect(created.status).toBe(201);
    expect(created.json).toMatchObject(PAPERS);
    const { id } = created.json;
    expect((await api.get(`/customers/${id}`, a.token)).json).toMatchObject(PAPERS);

    const blank = Object.fromEntries(Object.keys(PAPERS).map((field) => [field, field === 'passportRenewing' ? false : '']));
    const cleared = await api.patch(`/customers/${id}`, a.token, blank);
    expect(cleared.status).toBe(200);
    expect(cleared.json).toMatchObject(Object.fromEntries(Object.keys(PAPERS).map((field) => [field, field === 'passportRenewing' ? false : null])));
  });

  it('are optional: a customer has none, and no renewal', async () => {
    const { json } = await newCustomer();
    expect(json).toMatchObject({ fatherName: null, passportRenewing: false, passportExpected: null, meningitisDate: null, meningitisFile: null });
  });

  it('refuses a vaccine in the future, an unknown kind and a wrong phone', async () => {
    for (const wrong of [{ meningitisDate: '2999-01-01' }, { meningitisDate: '2026-02-31' }, { meningitisType: 'other' }, { contactPhone: 'abc' }, { passportRenewing: 'yes' }]) {
      expect((await newCustomer(wrong)).status, JSON.stringify(wrong)).toBe(400);
    }
  });

  it('keeps the day a new passport is expected only while it is being renewed', async () => {
    // Without the mark, the day is left out instead of failing.
    const { json } = await newCustomer({ passportExpected: '2027-01-15' });
    expect(json).toMatchObject({ passportRenewing: false, passportExpected: null });

    const patch = async (body: object) => (await api.patch(`/customers/${json.id}`, a.token, body)).json;
    expect(await patch({ passportRenewing: true, passportExpected: '2027-01-15' })).toMatchObject({ passportRenewing: true, passportExpected: '2027-01-15' });
    // Another field alone changes neither; the day alone can change.
    expect(await patch({ notes: 'x' })).toMatchObject({ passportRenewing: true, passportExpected: '2027-01-15' });
    expect(await patch({ passportExpected: '2027-01-20' })).toMatchObject({ passportRenewing: true, passportExpected: '2027-01-20' });
    expect(await patch({ passportRenewing: false })).toMatchObject({ passportRenewing: false, passportExpected: null });
    await expect(api.db.query('UPDATE "Customer" SET "passportExpected" = now() WHERE id = $1', [json.id])).rejects.toThrow(/passportExpected_check/);
  });

  it('come with an imported list', async () => {
    const res = await api.post('/customers/import', a.token, { source: 'excel', rows: [{ name: 'مستورد', ...PAPERS, passportRenewing: undefined, passportExpected: undefined }] });
    const [row] = res.json.rows;
    expect(row.status).toBe('created');
    expect((await api.get(`/customers/${row.customer.id}`, a.token)).json).toMatchObject({ fatherName: 'محمد', commune: 'باب الزوار', meningitisDate: '2026-10-01' });
  });
});

describe('the vaccination certificate', () => {
  it('is attached, replaced, never swept while in use, and deleted with the customer', async () => {
    const first = await upload(a);
    const { json } = await newCustomer({ meningitisFileId: first });
    expect(json.meningitisFile).toMatchObject({ id: first, originalName: 'carnet.pdf' });
    expect(await download(a, first)).toBe(200);
    expect(await download(b, first)).toBe(404);

    const second = await upload(a);
    expect((await api.patch(`/customers/${json.id}`, a.token, { meningitisFileId: second })).json.meningitisFile.id).toBe(second);
    expect(await rowExists(first)).toBe(false);

    // The clean-up of abandoned uploads takes one that belongs to nobody, not this one.
    const abandoned = await upload(a);
    await api.db.query(`UPDATE "StoredFile" SET "createdAt" = now() - interval '2 days' WHERE id = ANY($1)`, [[second, abandoned]]);
    await upload(a);
    await vi.waitFor(async () => expect(await rowExists(abandoned)).toBe(false), { timeout: 5000 });
    expect(await rowExists(second)).toBe(true);

    expect((await api.del(`/customers/${json.id}`, a.token)).status).toBe(200);
    expect(await rowExists(second)).toBe(false);
  });

  it('must be a certificate of this agency, for one customer', async () => {
    const mine = await upload(a);
    expect((await newCustomer({ meningitisFileId: await upload(b) })).status).toBe(400);
    expect((await newCustomer({ meningitisFileId: await upload(a, 'customer_passport') })).status).toBe(400);
    expect((await newCustomer({ meningitisFileId: mine })).status).toBe(201);
    expect((await newCustomer({ meningitisFileId: mine })).status).toBe(400);
  });
});

it("shows the papers on the programme's list and on its bookings", async () => {
  const customer = (await newCustomer(PAPERS)).json.id;
  const pkg = (await api.post('/umrah', a.token, { name: 'عمرة', status: 'open', capacity: 10, priceQuad: 1000 })).json.id;
  expect((await api.post(`/umrah/${pkg}/bookings`, a.token, { customerId: customer, pilgrims: [{ customerId: customer, roomType: 'quad' }] })).status).toBe(201);
  const { pilgrims, bookings } = (await api.get(`/umrah/${pkg}`, a.token)).json;
  expect(pilgrims[0]).toMatchObject(PAPERS);
  expect(bookings[0].customer.commune).toBe('باب الزوار');
});
