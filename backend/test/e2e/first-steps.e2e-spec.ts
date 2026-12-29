/**
 * The first steps of a new agency (interface audit, piece 7, step C): read
 * from the records, for admins only, until they are put away.
 */
import { readFileSync } from 'node:fs';
import { Api, Session, startApi, uniqueTag } from './support/api.js';

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 2)]);

let api: Api;
let admin: Session;
let other: Session;

beforeAll(async () => {
  api = await startApi();
  admin = await api.registerAgency('steps');
  other = await api.registerAgency('steps-other');
});
afterAll(() => api?.stop());

const steps = async (session: Session) => (await api.get('/settings/first-steps', session.token)).json;
const NONE = { logo: false, branch: false, staff: false, customer: false, booking: false };

it('starts with nothing done, and each record finishes its step', async () => {
  expect(await steps(admin)).toEqual(NONE);
  expect((await api.get('/settings', admin.token)).json.firstStepsHidden).toBe(false);

  const form = new FormData();
  form.append('purpose', 'agency_logo');
  form.append('file', new Blob([new Uint8Array(PNG)]), 'logo.png');
  const file = await (await fetch(`${api.base}/files`, { method: 'POST', headers: { Authorization: `Bearer ${admin.token}` }, body: form })).json();
  expect((await api.patch('/settings', admin.token, { logoFileId: file.id })).status).toBe(200);
  expect(await steps(admin)).toEqual({ ...NONE, logo: true });

  // The main branch exists from the start: its address is what is missing.
  expect((await api.patch(`/settings/branches/${admin.user.branchId}`, admin.token, { address: 'شارع ديدوش مراد' })).status).toBe(200);
  expect(await steps(admin)).toEqual({ ...NONE, logo: true, branch: true });

  await api.addStaff(admin, 'employee', admin.user.branchId);
  expect((await api.post('/customers', admin.token, { name: 'عميل أول', phone: '0555000001' })).status).toBe(201);
  expect(await steps(admin)).toEqual({ logo: true, branch: true, staff: true, customer: true, booking: false });

  const booking = await api.post('/bookings', admin.token, { type: 'visa', customerName: 'عميل أول', phone: '0555000001', amount: 1000, status: 'confirmed' });
  expect(booking.status, JSON.stringify(booking.json)).toBe(201);
  expect(await steps(admin)).toEqual({ logo: true, branch: true, staff: true, customer: true, booking: true });

  // Another agency's records count for nothing here.
  expect(await steps(other)).toEqual(NONE);
});

it('is for admins only, and stays away once hidden', async () => {
  const employee = await api.addStaff(other, 'employee', other.user.branchId);
  expect((await api.get('/settings/first-steps', employee.token)).status).toBe(403);
  expect((await api.post('/settings/first-steps/hide', employee.token)).status).toBe(403);

  expect((await api.post('/settings/first-steps/hide', other.token)).status).toBe(204);
  expect((await api.get('/settings', other.token)).json.firstStepsHidden).toBe(true);
  expect((await api.get('/settings', admin.token)).json.firstStepsHidden).toBe(false);
});

it('the migration spares agencies that already have a booking', async () => {
  const fresh = await api.registerAgency(`steps-fresh-${uniqueTag()}`);
  const sql = readFileSync('prisma/migrations/20270115000000_first_steps/migration.sql', 'utf8');
  const update = sql.slice(sql.indexOf('UPDATE')).replace(/;\s*$/, '');
  // Only these two agencies: the other test files' are left alone.
  await api.db.query(`${update.replace('WHERE EXISTS', 'WHERE (EXISTS')}) AND s."agencyId" = ANY($1)`, [[admin.user.agencyId, fresh.user.agencyId]]);
  expect((await api.get('/settings', admin.token)).json.firstStepsHidden).toBe(true);
  expect((await api.get('/settings', fresh.token)).json.firstStepsHidden).toBe(false);
});

it('an agency older than the settings gets them, past its first steps if it has a booking', async () => {
  for (const [session, hidden] of [[admin, true], [await api.registerAgency('steps-old'), false]] as const) {
    await api.db.query(`DELETE FROM "AgencySettings" WHERE "agencyId" = $1`, [session.user.agencyId]);
    // Written by the first change as well as by the first reading.
    expect((await api.patch('/settings', session.token, { phone: '0555000002' })).json).toMatchObject({
      firstStepsHidden: hidden, phone: '0555000002', monthlyTarget: 0,
    });
  }
});
