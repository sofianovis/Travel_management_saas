/**
 * The mahram of a pilgrim (phase 2, piece 4, step B): someone on the same
 * programme, what is left when they withdraw, and the agency's own rule.
 */
import { Api, Session, eventually, startApi } from './support/api.js';

let api: Api;
let a: Session;
let b: Session;

/** Books people onto a new programme, together; their pilgrim ids, in the same order. */
async function trip(session: Session, people: Array<Record<string, unknown>>, apart = false) {
  const pkg = (await api.post('/umrah', session.token, { name: 'عمرة', status: 'open', capacity: 20, priceQuad: 1000 })).json.id as string;
  const customers: string[] = [];
  for (const person of people) customers.push((await api.post('/customers', session.token, person)).json.id);
  const groups = apart ? customers.map((id) => [id]) : [customers];
  const bookings: string[] = [];
  for (const ids of groups) {
    const res = await api.post(`/umrah/${pkg}/bookings`, session.token, { customerId: ids[0], pilgrims: ids.map((customerId) => ({ customerId, roomType: 'quad' })) });
    expect(res.status).toBe(201);
    bookings.push(res.json.id);
  }
  const pilgrims = await list(session, pkg);
  return { pkg, bookings, ids: customers.map((id) => pilgrims.find((p) => p.customerId === id)!.id) };
}
type Line = { id: string; customerId: string; mahramId: string | null; mahramRelation: string | null };
const list = async (session: Session, pkg: string) => (await api.get(`/umrah/${pkg}`, session.token)).json.pilgrims as Line[];
const setMahram = (session: Session, pilgrim: string, mahram: unknown) => api.patch(`/umrah/pilgrims/${pilgrim}`, session.token, { mahram });

const WIFE = { name: 'أمينة', gender: 'female', mahramName: 'كريم بن علي', mahramRelation: 'زوج' };
const HUSBAND = { name: 'كريم', gender: 'male' };

beforeAll(async () => {
  api = await startApi();
  a = await api.registerAgency('mahram');
  b = await api.registerAgency('mahram-b');
});
afterAll(() => api?.stop());

describe('the mahram of a pilgrim', () => {
  it('is someone on the same programme, with what they are to the pilgrim', async () => {
    const { pkg, ids: [wife, husband] } = await trip(a, [WIFE, HUSBAND]);
    // Until one is chosen, the name typed on the customer's file is shown apart.
    expect((await list(a, pkg)).find((p) => p.id === wife)).toMatchObject({
      mahramId: null, mahramRelation: null, mahramNote: { name: 'كريم بن علي', relation: 'زوج' },
    });
    expect((await list(a, pkg)).find((p) => p.id === husband)).toMatchObject({ mahramNote: null });

    const linked = await setMahram(a, wife, { pilgrimId: husband, relation: 'husband' });
    expect(linked.status).toBe(200);
    expect(linked.json).toMatchObject({ mahramId: husband, mahramRelation: 'husband', mahramNote: { name: 'كريم بن علي' } });

    // Another change leaves it; null takes it away.
    expect((await api.patch(`/umrah/pilgrims/${wife}`, a.token, { busNumber: '2' })).json).toMatchObject({ mahramId: husband, mahramRelation: 'husband' });
    expect((await setMahram(a, wife, null)).json).toMatchObject({ mahramId: null, mahramRelation: null });
  });

  it('is never oneself, someone on another programme or in another agency', async () => {
    const { ids: [wife, husband] } = await trip(a, [WIFE, HUSBAND]);
    const elsewhere = await trip(a, [HUSBAND]);
    const theirs = await trip(b, [HUSBAND]);
    for (const pilgrimId of [wife, elsewhere.ids[0], theirs.ids[0], crypto.randomUUID()]) {
      expect((await setMahram(a, wife, { pilgrimId, relation: 'husband' })).status).toBe(400);
    }
    expect((await setMahram(b, wife, { pilgrimId: husband, relation: 'husband' })).status).toBe(404);
  });

  it('needs a known relation, and nothing else', async () => {
    const { ids: [wife, husband] } = await trip(a, [WIFE, HUSBAND]);
    for (const wrong of [{ pilgrimId: husband }, { pilgrimId: husband, relation: 'friend' }, { relation: 'husband' }, { pilgrimId: 'x', relation: 'husband' }, 'x', []]) {
      expect((await setMahram(a, wife, wrong)).status, JSON.stringify(wrong)).toBe(400);
    }
  });

  it('leaves a trace when they withdraw, in every booking, and in the activity log', async () => {
    const { pkg, bookings, ids: [husband, wife, sister] } = await trip(a, [HUSBAND, WIFE, { name: 'سعاد', gender: 'female' }], true);
    await setMahram(a, wife, { pilgrimId: husband, relation: 'husband' });
    await setMahram(a, sister, { pilgrimId: husband, relation: 'brother' });

    expect((await api.post(`/umrah/bookings/${bookings[0]}/withdraw`, a.token, { pilgrimIds: [husband], refundAmount: 0 })).status).toBe(200);
    const left = await list(a, pkg);
    expect(left).toHaveLength(2);
    // The relation without a person: they had one, who withdrew.
    expect(left.find((p) => p.id === wife)).toMatchObject({ mahramId: null, mahramRelation: 'husband' });
    expect(left.find((p) => p.id === sister)).toMatchObject({ mahramId: null, mahramRelation: 'brother' });
    await eventually(async () => {
      const { rows } = await api.db.query(`SELECT details FROM "ActivityLog" WHERE "agencyId" = $1 AND action = 'انسحاب معتمر' ORDER BY "createdAt" DESC LIMIT 1`, [a.user.agencyId]);
      expect(rows[0]?.details).toMatch(/بقي دون محرم: (أمينة، سعاد|سعاد، أمينة)/);
    });
    expect((await setMahram(a, wife, null)).json).toMatchObject({ mahramRelation: null });
  });

  it('may withdraw together with those they travel with', async () => {
    const { pkg, bookings, ids: [wife, husband] } = await trip(a, [WIFE, HUSBAND]);
    await setMahram(a, wife, { pilgrimId: husband, relation: 'husband' });
    expect((await api.post(`/umrah/bookings/${bookings[0]}/withdraw`, a.token, { pilgrimIds: [wife, husband], refundAmount: 0 })).status).toBe(200);
    expect(await list(a, pkg)).toHaveLength(0);
  });

  it('is guarded by the database too', async () => {
    const { ids: [wife, husband] } = await trip(a, [WIFE, HUSBAND]);
    const set = (sql: string, ...values: string[]) => api.db.query(`UPDATE "Pilgrim" SET ${sql} WHERE id = $1`, [wife, ...values]);
    await expect(set(`"mahramId" = $1, "mahramRelation" = 'other'`)).rejects.toThrow(/mahramId_check/);
    await expect(set('"mahramId" = $2', husband)).rejects.toThrow(/mahramId_check/);
    await expect(set(`"mahramRelation" = 'friend'`)).rejects.toThrow(/mahramRelation_check/);
  });
});

it('each agency chooses who its staff are warned about', async () => {
  expect((await api.get('/settings', a.token)).json.mahramRule).toBe('women_minors');
  expect((await api.patch('/settings', a.token, { mahramRule: 'minors' })).json.mahramRule).toBe('minors');
  expect((await api.patch('/settings', a.token, { mahramRule: 'men' })).status).toBe(400);
  // A blank leaves it; the other agency keeps its own.
  expect((await api.patch('/settings', a.token, { mahramRule: '' })).json.mahramRule).toBe('minors');
  expect((await api.get('/settings', b.token)).json.mahramRule).toBe('women_minors');
});

it('an agency with linked pilgrims can still be deleted', async () => {
  const c = await api.registerAgency('mahram-c');
  const { ids: [wife, husband] } = await trip(c, [WIFE, HUSBAND]);
  await setMahram(c, wife, { pilgrimId: husband, relation: 'husband' });
  await api.db.query('DELETE FROM "Agency" WHERE id = $1', [c.user.agencyId]);
  expect((await api.db.query('SELECT 1 FROM "Pilgrim" WHERE id = ANY($1)', [[wife, husband]])).rowCount).toBe(0);
});
