/**
 * Reading a passport (phase 2, piece 1): from the uploaded photo to the
 * customer's fields, through the real reading thread of the built API. Who
 * may read a file is the same as who may open it. The photos are invented.
 */
import { readFileSync } from 'node:fs';
import { Api, Session, startApi } from './support/api.js';

const photo = (name: string) => readFileSync(new URL(`../fixtures/passports/${name}`, import.meta.url));

let api: Api;
let admin: Session;
let other: Session;
let emp1: Session;
let emp2: Session;

async function upload(session: Session, bytes: Buffer, purpose = 'customer_passport', name = 'passport.jpg'): Promise<string> {
  const form = new FormData();
  form.append('purpose', purpose);
  form.append('file', new Blob([new Uint8Array(bytes)]), name);
  const res = await fetch(api.base + '/files', { method: 'POST', headers: { Authorization: `Bearer ${session.token}` }, body: form });
  expect(res.status).toBe(201);
  return ((await res.json()) as { id: string }).id;
}
const read = (session: Session | null, fileId: unknown) => api.post('/passports/read', session?.token ?? null, { fileId });

beforeAll(async () => {
  api = await startApi();
  admin = await api.registerAgency('passports');
  other = await api.registerAgency('passports-b');
  emp1 = await api.addStaff(admin, 'employee', admin.user.branchId);
  emp2 = await api.addStaff(admin, 'employee', admin.user.branchId);
});
afterAll(() => api?.stop());

describe('reading a passport photo', () => {
  it('gives the values of the form, and saves nothing', async () => {
    const res = await read(emp1, await upload(emp1, photo('tilted.jpg')));
    expect(res.status).toBe(200);
    expect(res.json).toEqual({
      reading: {
        lastNameLatin: { value: 'GUERROUDJ', trust: 'compare' },
        firstNameLatin: { value: 'ZINEB', trust: 'compare' },
        passport: { value: '840926256', trust: 'verified' },
        nationality: { value: 'DZA', trust: 'compare' },
        dateOfBirth: { value: '1940-12-28', trust: 'verified' },
        passportExpiry: { value: '2031-03-06', trust: 'verified' },
        gender: { value: 'female', trust: 'compare' },
      },
      turn: 0,
    });
    expect((await api.get('/customers/stats', admin.token)).json.total).toBe(0);
  });

  it('reads several photos sent together, and writes nobody in the log', async () => {
    const ids = await Promise.all(['on-its-side.jpg', 'dark-and-blurred.jpg', 'upside-down.jpg'].map((name) => upload(emp1, photo(name))));
    const numbers = (await Promise.all(ids.map((id) => read(emp1, id)))).map((res) => res.json.reading.passport.value);
    expect(numbers).toEqual(['979411168', '605120086', '303857029']);
    expect(api.output).not.toMatch(/979411168|TOUATI|605120086|KACI|303857029/);
  });

  it('says so when there is nothing to read, a damaged picture included', async () => {
    expect((await read(emp1, await upload(emp1, photo('without-its-lines.jpg')))).json).toEqual({ reading: null, turn: 0 });
    const damaged = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64, 1)]);
    const res = await read(emp1, await upload(emp1, damaged));
    expect(res).toMatchObject({ status: 200, json: { reading: null } });
    // The thread survives it.
    expect((await read(emp1, await upload(emp1, photo('on-its-side.jpg')))).json.reading.passport.trust).toBe('verified');
  });
});

describe('what cannot be read', () => {
  it('a PDF, with a reason; a file that is not a passport; an id that is not one', async () => {
    const pdf = await read(emp1, await upload(emp1, Buffer.from('%PDF-1.7\n%%EOF\n'), 'customer_passport', 'passport.pdf'));
    expect(pdf.status).toBe(400);
    expect(pdf.json.message).toContain('PDF');
    expect((await read(emp1, await upload(emp1, photo('tilted.jpg'), 'customer_photo'))).status).toBe(404);
    expect((await read(emp1, 'passport.jpg')).status).toBe(400);
  });

  it("somebody else's upload, another agency's file, or anything without signing in", async () => {
    const id = await upload(emp1, photo('tilted.jpg'));
    expect((await read(null, id)).status).toBe(401);
    expect((await read(emp2, id)).status).toBe(404); // not attached yet: its uploader and the admin only
    expect((await read(other, id)).status).toBe(404);
    expect((await read(admin, id)).status).toBe(200);
    // Attached to a customer, colleagues may read it like they may open it.
    expect((await api.post('/customers', emp1.token, { name: 'زينب', passportFileId: id })).status).toBe(201);
    expect((await read(emp2, id)).status).toBe(200);
    expect((await read(other, id)).status).toBe(404);
  });
});
