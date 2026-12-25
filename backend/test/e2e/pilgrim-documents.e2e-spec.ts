/**
 * Missing documents (phase 2, piece 4, step C): what the list of pilgrims
 * says of their papers, the ones staff tick, and the agency's own list.
 */
import { Api, Session, eventually, startApi } from './support/api.js';

let api: Api;
let a: Session;
let b: Session;

const SIX = ['passport', 'passport_scan', 'passport_validity', 'photo', 'vaccine', 'contract'];
type Line = { id: string; customerId: string; contractSignedAt: string | null; contractSignedBy: string | null } & Record<string, unknown>;

/** One booking for these people on a new programme. */
async function trip(session: Session, names: string[]) {
  const pkg = (await api.post('/umrah', session.token, { name: 'عمرة', status: 'open', capacity: 20, priceQuad: 1000 })).json.id as string;
  const customers: string[] = [];
  for (const name of names) customers.push((await api.post('/customers', session.token, { name })).json.id);
  const res = await api.post(`/umrah/${pkg}/bookings`, session.token, {
    customerId: customers[0], pilgrims: customers.map((customerId) => ({ customerId, roomType: 'quad' })),
  });
  expect(res.status).toBe(201);
  const lines = await list(session, pkg);
  return { pkg, booking: res.json.id as string, customers, ids: customers.map((id) => lines.find((p) => p.customerId === id)!.id) };
}
const list = async (session: Session, pkg: string) => (await api.get(`/umrah/${pkg}`, session.token)).json.pilgrims as Line[];
const lastLog = async (session: Session, action: string) =>
  (await api.db.query('SELECT details FROM "ActivityLog" WHERE "agencyId" = $1 AND action = $2 ORDER BY "createdAt" DESC LIMIT 1', [session.user.agencyId, action])).rows[0]?.details as string | undefined;

beforeAll(async () => {
  api = await startApi();
  a = await api.registerAgency('documents');
  b = await api.registerAgency('documents-b');
});
afterAll(() => api?.stop());

describe('the papers staff tick', () => {
  it('keep the day and the person of the first tick', async () => {
    const { pkg, ids: [pilgrim] } = await trip(a, ['أمينة']);
    expect((await list(a, pkg))[0]).toMatchObject({ contractSignedAt: null, contractSignedBy: null, parentalConsentAt: null, parentalConsentBy: null });

    const signed = await api.patch(`/umrah/pilgrims/${pilgrim}`, a.token, { contractSigned: true });
    expect(signed.status).toBe(200);
    expect(signed.json).toMatchObject({ contractSignedBy: a.user.name, parentalConsentAt: null });
    const since = signed.json.contractSignedAt;
    expect(Math.abs(Date.now() - Date.parse(since))).toBeLessThan(60_000);
    // Only the name of who ticked it leaves the API.
    expect(Object.keys(signed.json)).toEqual(expect.not.arrayContaining(['photoFile', 'passportFile', 'meningitisFile']));

    // Ticked again, or another change: the first day stays.
    expect((await api.patch(`/umrah/pilgrims/${pilgrim}`, a.token, { contractSigned: true })).json.contractSignedAt).toBe(since);
    expect((await api.patch(`/umrah/pilgrims/${pilgrim}`, a.token, { busNumber: '1', contractSigned: null })).json.contractSignedAt).toBe(since);

    expect((await api.patch(`/umrah/pilgrims/${pilgrim}`, a.token, { parentalConsent: true })).json).toMatchObject({ parentalConsentBy: a.user.name, contractSignedAt: since });
    await eventually(async () => expect(await lastLog(a, 'وثائق معتمر')).toBe('ترخيص الوالدين مستلم: أمينة'));
    expect((await api.patch(`/umrah/pilgrims/${pilgrim}`, a.token, { contractSigned: false })).json).toMatchObject({ contractSignedAt: null, contractSignedBy: null });
    await eventually(async () => expect(await lastLog(a, 'وثائق معتمر')).toBe('عقد غير موقّع: أمينة'));
    expect((await api.patch(`/umrah/pilgrims/${pilgrim}`, a.token, { contractSigned: 'yes' })).status).toBe(400);
  });

  it('can be ticked for a whole booking at once', async () => {
    const { pkg, booking, ids: [first] } = await trip(a, ['كريم', 'أمينة', 'لينة']);
    const other = await trip(a, ['عمر']);
    const since = (await api.patch(`/umrah/pilgrims/${first}`, a.token, { contractSigned: true })).json.contractSignedAt;

    const all = await api.patch(`/umrah/bookings/${booking}/contract`, a.token, { signed: true });
    expect(all.status).toBe(200);
    expect(all.json).toHaveLength(3);
    expect((all.json as Line[]).every((p) => p.contractSignedAt && p.contractSignedBy === a.user.name)).toBe(true);
    // Who had signed before keeps that day; only the two others are in the log.
    expect((await list(a, pkg)).find((p) => p.id === first)!.contractSignedAt).toBe(since);
    await eventually(async () => expect(await lastLog(a, 'وثائق معتمر')).toMatch(/^عقد موقّع: (أمينة، لينة|لينة، أمينة) \(U-\d{4}-\d{4}\)$/));
    expect((await list(a, other.pkg))[0].contractSignedAt).toBeNull();

    const none = await api.patch(`/umrah/bookings/${booking}/contract`, a.token, { signed: false });
    expect((none.json as Line[]).every((p) => p.contractSignedAt === null && p.contractSignedBy === null)).toBe(true);
  });

  it('belong to the agency, and need a yes or a no', async () => {
    const { booking, ids: [pilgrim] } = await trip(a, ['كريم']);
    expect((await api.patch(`/umrah/bookings/${booking}/contract`, b.token, { signed: true })).status).toBe(404);
    expect((await api.patch(`/umrah/pilgrims/${pilgrim}`, b.token, { contractSigned: true })).status).toBe(404);
    expect((await api.patch(`/umrah/bookings/${booking}/contract`, 'not-a-token', { signed: true })).status).toBe(401);
    for (const wrong of [{}, { signed: null }, { signed: 'true' }]) {
      expect((await api.patch(`/umrah/bookings/${booking}/contract`, a.token, wrong)).status, JSON.stringify(wrong)).toBe(400);
    }
  });
});

it('the list says when each scan was uploaded, and gives only the photo to open, for the badge', async () => {
  const { pkg, customers: [customer] } = await trip(a, ['سعاد']);
  expect((await list(a, pkg))[0].scans).toEqual({ photo: null, passport: null, vaccine: null });

  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  const upload = async (purpose: string) => {
    const form = new FormData();
    form.set('purpose', purpose);
    form.set('file', new Blob([new Uint8Array(png)], { type: 'image/png' }), 'p.png');
    const uploaded = await fetch(`${api.base}/files`, { method: 'POST', headers: { Authorization: `Bearer ${a.token}` }, body: form });
    expect(uploaded.status).toBe(201);
    return (await uploaded.json()) as { id: string; createdAt: string };
  };
  const file = await upload('customer_passport');
  expect((await api.patch(`/customers/${customer}`, a.token, { passportFileId: file.id })).status).toBe(200);

  const [line] = await list(a, pkg);
  expect(line.scans).toEqual({ photo: null, passport: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/), vaccine: null });
  expect(JSON.stringify(line)).not.toContain(file.id);

  const face = await upload('customer_photo');
  expect((await api.patch(`/customers/${customer}`, a.token, { photoFileId: face.id })).status).toBe(200);
  expect((await list(a, pkg))[0]).toMatchObject({ photoFileId: face.id, scans: { photo: expect.stringMatching(/^\d{4}-/) } });
});

it('each agency chooses what a file must hold', async () => {
  const choose = (pilgrimDocuments: unknown) => api.patch('/settings', a.token, { pilgrimDocuments });
  expect((await api.get('/settings', a.token)).json.pilgrimDocuments).toEqual(SIX);
  // Always kept in the same order.
  expect((await choose(['parental_consent', 'contract', 'photo'])).json.pilgrimDocuments).toEqual(['photo', 'contract', 'parental_consent']);
  expect((await choose(null)).json.pilgrimDocuments).toEqual(['photo', 'contract', 'parental_consent']);
  expect((await choose([])).json.pilgrimDocuments).toEqual([]);
  for (const wrong of [['visa'], ['photo', 'photo'], 'photo', [null]]) expect((await choose(wrong)).status, JSON.stringify(wrong)).toBe(400);
  expect((await api.get('/settings', b.token)).json.pilgrimDocuments).toEqual(SIX);
  await expect(api.db.query(`UPDATE "AgencySettings" SET "pilgrimDocuments" = '{visa}' WHERE "agencyId" = $1`, [a.user.agencyId])).rejects.toThrow(/pilgrimDocuments_check/);
});

it('an agency with ticked papers can still be deleted', async () => {
  const c = await api.registerAgency('documents-c');
  const { booking, ids } = await trip(c, ['كريم']);
  await api.patch(`/umrah/bookings/${booking}/contract`, c.token, { signed: true });
  await api.db.query('DELETE FROM "Agency" WHERE id = $1', [c.user.agencyId]);
  expect((await api.db.query('SELECT 1 FROM "Pilgrim" WHERE id = ANY($1)', [ids])).rowCount).toBe(0);
});
