/**
 * Follow-up (phase 2, piece 5, step A): where each pilgrim is with ONPO, the
 * insurance, Nusuk and the visa, and the steps an agency chooses to follow.
 */
import { businessDate, addDays } from '../../src/common/dates.js';
import { Api, Session, eventually, startApi } from './support/api.js';

let api: Api;
let a: Session;
let b: Session;
const TODAY = businessDate();
const TOMORROW = addDays(TODAY, 1);
const LAST_WEEK = addDays(TODAY, -7);

type Step = { state: string; number: string | null; date: string | null; by: string | null };
type Line = { id: string; customerId: string; steps: Record<string, Step> };

async function trip(session: Session, names: string[]) {
  const pkg = (await api.post('/umrah', session.token, { name: 'عمرة المتابعة', status: 'open', capacity: 20, priceQuad: 1000 })).json.id as string;
  const customers: string[] = [];
  for (const name of names) customers.push((await api.post('/customers', session.token, { name })).json.id);
  const res = await api.post(`/umrah/${pkg}/bookings`, session.token, {
    customerId: customers[0], pilgrims: customers.map((customerId) => ({ customerId, roomType: 'quad' })),
  });
  expect(res.status).toBe(201);
  const lines = await list(session, pkg);
  return { pkg, customers, ids: customers.map((id) => lines.find((p) => p.customerId === id)!.id) };
}
const list = async (session: Session, pkg: string) => (await api.get(`/umrah/${pkg}`, session.token)).json.pilgrims as Line[];
const change = (session: Session, pkg: string, body: object) => api.patch(`/umrah/${pkg}/steps`, session.token, body);
const lastLog = async (session: Session) =>
  (await api.db.query('SELECT details FROM "ActivityLog" WHERE "agencyId" = $1 AND action = $2 ORDER BY "createdAt" DESC LIMIT 1', [session.user.agencyId, 'متابعة معتمر'])).rows[0]?.details as string | undefined;

beforeAll(async () => {
  api = await startApi();
  a = await api.registerAgency('steps');
  b = await api.registerAgency('steps-b');
});
afterAll(() => api?.stop());

describe('the details typed on the ONPO and Nusuk sites', () => {
  it('come with each pilgrim, first and family names apart', async () => {
    const details = {
      name: 'كريم بن علي', firstName: 'كريم', lastName: 'بن علي', nameLatin: 'KARIM BENALI', firstNameLatin: 'KARIM', lastNameLatin: 'BENALI',
      nin: '109750301000000001', email: 'karim@example.invalid',
    };
    const { id: customerId } = (await api.post('/customers', a.token, details)).json;
    const pkg = (await api.post('/umrah', a.token, { name: 'عمرة النسخ', status: 'open', capacity: 5, priceQuad: 1000 })).json.id as string;
    expect((await api.post(`/umrah/${pkg}/bookings`, a.token, { customerId, pilgrims: [{ customerId, roomType: 'quad' }] })).status).toBe(201);
    const [pilgrim] = await list(a, pkg);
    expect(pilgrim).toMatchObject(details);
    // Still there after a change, which returns the same line.
    expect((await change(a, pkg, { step: 'nusuk', pilgrimIds: [pilgrim.id], state: 'sent' })).json[0]).toMatchObject(details);
  });
});

describe('one step of one pilgrim', () => {
  it('keeps its state, number, day and author', async () => {
    const { pkg, ids: [pilgrim], customers } = await trip(a, ['أمينة']);
    expect((await list(a, pkg))[0].steps).toEqual({});

    const sent = await change(a, pkg, { step: 'visa', pilgrimIds: [pilgrim], state: 'sent' });
    expect(sent.status).toBe(200);
    expect(sent.json).toHaveLength(1);
    expect(sent.json[0]).toMatchObject({ id: pilgrim, name: 'أمينة', steps: { visa: { state: 'sent', number: null, date: TODAY, by: a.user.name } } });
    await eventually(async () => expect(await lastLog(a)).toBe('التأشيرة (مُرسل): أمينة - عمرة المتابعة'));

    // The day of issue, and the number, as written on the visa.
    const done = await change(a, pkg, { step: 'visa', pilgrimIds: [pilgrim], state: 'done', number: ' V-1 ', date: LAST_WEEK });
    expect(done.json[0].steps.visa).toEqual({ state: 'done', number: 'V-1', date: LAST_WEEK, by: a.user.name });
    // Another step does not touch it, and the customer's file shows the visa.
    await change(a, pkg, { step: 'nusuk', pilgrimIds: [pilgrim], number: 'N-7' });
    expect((await list(a, pkg))[0].steps).toEqual({ visa: done.json[0].steps.visa, nusuk: { state: 'todo', number: 'N-7', date: null, by: a.user.name } });
    expect((await api.get(`/customers/${customers[0]}`, a.token)).json.pilgrims[0]).toMatchObject({ visa: 'done' });

    const again = await change(a, pkg, { step: 'visa', pilgrimIds: [pilgrim], state: 'todo', number: '' });
    expect(again.json[0].steps.visa).toMatchObject({ state: 'todo', number: null, date: null });
  });

  it('refuses what makes no sense', async () => {
    const { pkg, ids: [pilgrim] } = await trip(a, ['سعاد']);
    const refused = async (body: object) => (await change(a, pkg, { step: 'visa', pilgrimIds: [pilgrim], ...body })).status;
    expect(await refused({ state: 'at_embassy' })).toBe(400);
    expect(await refused({ step: 'embassy', state: 'done' })).toBe(400);
    expect(await refused({ state: 'done', date: TOMORROW })).toBe(400);
    expect(await refused({ state: 'done', date: '2026-02-31' })).toBe(400);
    // A day for a step that has not started.
    expect(await refused({ date: TODAY })).toBe(400);
    expect(await refused({ pilgrimIds: [], state: 'done' })).toBe(400);
    expect(await refused({ pilgrimIds: [pilgrim, pilgrim], state: 'done' })).toBe(400);
    expect((await list(a, pkg))[0].steps).toEqual({});
  });
});

describe('many pilgrims at once', () => {
  it('moves them together, and leaves those already there as they were', async () => {
    const names = ['م1', 'م2', 'م3', 'م4', 'م5', 'م6', 'م7'];
    const { pkg, ids } = await trip(a, names);
    await change(a, pkg, { step: 'insurance', pilgrimIds: [ids[0]], state: 'done', number: 'P-0', date: LAST_WEEK });
    const res = await change(a, pkg, { step: 'insurance', pilgrimIds: ids, state: 'done' });
    expect(res.json).toHaveLength(7);
    const steps = new Map((res.json as Line[]).map((p) => [p.id, p.steps.insurance]));
    expect(steps.get(ids[0])).toMatchObject({ number: 'P-0', date: LAST_WEEK });
    expect(ids.slice(1).map((id) => steps.get(id)!.date)).toEqual(Array(6).fill(TODAY));
    // Only those who moved, counted beyond five.
    await eventually(async () => expect(await lastLog(a)).toBe('التأمين (تم): عدد المعتمرين 6 - عمرة المتابعة'));
  });

  it('changes nobody when one is not on the programme', async () => {
    const mine = await trip(a, ['ن1']);
    const other = await trip(a, ['ن2']);
    const foreign = await trip(b, ['ن3']);
    for (const stranger of [other.ids[0], foreign.ids[0]]) {
      expect((await change(a, mine.pkg, { step: 'onpo', pilgrimIds: [mine.ids[0], stranger], state: 'sent' })).status).toBe(404);
    }
    expect((await change(b, mine.pkg, { step: 'onpo', pilgrimIds: [mine.ids[0]], state: 'sent' })).status).toBe(404);
    expect((await list(a, mine.pkg))[0].steps).toEqual({});
    expect((await list(b, foreign.pkg))[0].steps).toEqual({});
  });
});

describe('the steps an agency follows', () => {
  it('start with the four, then are its own choice', async () => {
    expect((await api.get('/settings', b.token)).json.followUpSteps).toEqual(['onpo', 'insurance', 'nusuk', 'visa']);
    expect((await api.patch('/settings', b.token, { followUpSteps: ['visa', 'onpo'] })).json.followUpSteps).toEqual(['onpo', 'visa']);
    expect((await api.patch('/settings', b.token, { followUpSteps: null })).json.followUpSteps).toEqual(['onpo', 'visa']);
    expect((await api.patch('/settings', b.token, { followUpSteps: ['embassy'] })).status).toBe(400);
    expect((await api.patch('/settings', b.token, { followUpSteps: [] })).json.followUpSteps).toEqual([]);
    expect((await api.get('/settings', a.token)).json.followUpSteps).toHaveLength(4);
  });
});
