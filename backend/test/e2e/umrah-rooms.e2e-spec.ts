/**
 * Rooms by hotel (phase 2, piece 7): each hotel of a programme has its own
 * rooms, and a pilgrim one place at most in each. What is proposed is tested
 * in src/umrah/umrah-room-proposal.spec.ts.
 */
import { Api, Session, eventually, startApi } from './support/api.js';

let api: Api;
let a: Session;
let b: Session;

type Room = { id: string; stayId: string; position: number; roomType: string; number: string | null; pilgrimIds: string[] };
type Person = [name: string, gender: string | null, over?: { kind?: string; dateOfBirth?: string; roomType?: string }];

/** A programme with two hotels, and one booking per list of people. */
async function trip(...bookings: Person[][]) {
  const pkg = (await api.post('/umrah', a.token, {
    name: 'عمرة الغرف', status: 'open', departure: '2027-02-20', returnDate: '2027-03-06', capacity: 40,
    priceQuad: 1000, priceDouble: 1500, priceChildBed: 800, priceChildNoBed: 500, priceInfant: 100,
    stays: [{ city: 'madinah', hotel: 'فندق المدينة' }, { city: 'makkah' }],
  })).json;
  const ids: Record<string, string> = {};
  const customers: Record<string, string> = {};
  for (const people of bookings) {
    const pilgrims: object[] = [];
    for (const [name, gender, { kind = 'adult', roomType = 'quad', dateOfBirth } = {}] of people) {
      customers[name] = (await api.post('/customers', a.token, { name, gender, dateOfBirth })).json.id;
      pilgrims.push({ customerId: customers[name], roomType, kind });
    }
    const res = await api.post(`/umrah/${pkg.id}/bookings`, a.token, { customerId: customers[people[0][0]], pilgrims });
    expect(res.status, JSON.stringify(res.json)).toBe(201);
  }
  const detail = await read(pkg.id);
  for (const p of detail.pilgrims) ids[p.name] = p.id;
  const [madinah, makkah] = detail.stays.map(({ id }: { id: string }) => id) as string[];
  return { pkg: pkg.id as string, madinah, makkah, ids, customers };
}
const read = async (pkg: string) => (await api.get(`/umrah/${pkg}`, a.token)).json;
const add = (stay: string, roomType: string, pilgrimIds?: string[], token = a.token) => api.post(`/umrah/stays/${stay}/rooms`, token, { roomType, pilgrimIds });
const move = (stay: string, roomId: string | null, pilgrimIds: string[]) => api.patch(`/umrah/stays/${stay}/places`, a.token, { roomId, pilgrimIds });
const change = (stay: string, room: string, body: object) => api.patch(`/umrah/stays/${stay}/rooms/${room}`, a.token, body);
/** People by room, in the order of the rooms. */
const inside = (rooms: Room[]) => rooms.map(({ pilgrimIds }) => [...pilgrimIds].sort());
/** What the activity log says about the rooms of the programmes with this name: a test that counts the entries gives its programme its own name. */
const logs = async (programme: string) =>
  (await api.db.query('SELECT details FROM "ActivityLog" WHERE "agencyId" = $1 AND action = $2 ORDER BY "createdAt"', [a.user.agencyId, 'غرف العمرة'])).rows
    .map(({ details }) => details as string)
    .filter((details) => details.endsWith(` - ${programme}`));
const rename = async (pkg: string, name: string) => expect((await api.patch(`/umrah/${pkg}`, a.token, { name })).status).toBe(200);

beforeAll(async () => {
  api = await startApi();
  a = await api.registerAgency('rooms');
  b = await api.registerAgency('rooms-b');
});
afterAll(() => api?.stop());

describe('the rooms of one hotel', () => {
  it('take people, up to their beds; the other hotel is not touched', async () => {
    const { pkg, madinah, makkah, ids } = await trip([['علي', 'male'], ['عمر', 'male'], ['سعيد', 'male']]);
    const res = await add(madinah, 'double', [ids['علي'], ids['عمر']]);
    expect(res.status).toBe(201);
    expect(res.json).toEqual([{ id: expect.any(String), stayId: madinah, position: 1, roomType: 'double', number: null, pilgrimIds: expect.any(Array) }]);
    const [room] = res.json as Room[];
    expect(inside(res.json)).toEqual([[ids['علي'], ids['عمر']].sort()]);
    // Full; already in it is not one more.
    expect((await move(madinah, room.id, [ids['سعيد']])).status).toBe(409);
    expect((await move(madinah, room.id, [ids['علي'], ids['سعيد']])).status).toBe(409);
    expect((await move(madinah, room.id, [ids['علي']])).status).toBe(200);

    expect((await add(makkah, 'quad', [ids['علي'], ids['عمر'], ids['سعيد']])).status).toBe(201);
    const { rooms, stays } = await read(pkg);
    expect(rooms.map(({ stayId, roomType }: Room) => [stayId, roomType])).toEqual([[madinah, 'double'], [makkah, 'quad']]);
    expect(stays[0]).not.toHaveProperty('rooms');
  });

  it('people move from one room to another, and out', async () => {
    const { madinah, ids } = await trip([['هند', 'female'], ['ليلى', 'female'], ['مريم', 'female']]);
    const [one] = (await add(madinah, 'quad', [ids['هند'], ids['ليلى']])).json as Room[];
    const [, two] = (await add(madinah, 'quad')).json as Room[];
    expect(two.position).toBe(2);
    expect(inside((await move(madinah, two.id, [ids['هند'], ids['مريم']])).json)).toEqual([[ids['ليلى']], [ids['هند'], ids['مريم']].sort()]);
    expect(inside((await move(madinah, null, [ids['هند'], ids['ليلى']])).json)).toEqual([[], [ids['مريم']]]);
    // The first place left empty is taken again: the others keep their name.
    const left = await api.del(`/umrah/stays/${madinah}/rooms/${one.id}`, a.token);
    expect(left.json.map(({ position }: Room) => position)).toEqual([2]);
    expect((await add(madinah, 'single')).json.map(({ position }: Room) => position)).toEqual([1, 2]);
    expect((await move(madinah, one.id, [ids['هند']])).status).toBe(404);
  });

  it('a room gets the number of the hotel, once, and another type while people still fit', async () => {
    const { madinah, makkah, ids } = await trip([['أول', 'male'], ['ثان', 'male'], ['ثالث', 'male']]);
    const [one] = (await add(madinah, 'quad', Object.values(ids))).json as Room[];
    const [, two] = (await add(madinah, 'quad')).json as Room[];
    const [far] = (await add(makkah, 'quad')).json as Room[];
    expect((await change(madinah, one.id, { number: ' 412 ' })).json[0]).toMatchObject({ number: '412', roomType: 'quad' });
    expect((await change(madinah, two.id, { number: '412' })).status).toBe(409);
    expect((await change(makkah, far.id, { number: '412' })).status).toBe(200); // another hotel
    expect((await change(madinah, one.id, { number: '412' })).status).toBe(200); // its own
    expect((await change(madinah, one.id, { roomType: 'double' })).status).toBe(409);
    expect((await change(madinah, one.id, { roomType: 'triple' })).json[0]).toMatchObject({ number: '412', roomType: 'triple' });
    expect((await change(madinah, one.id, { number: '' })).json[0].number).toBeNull();
    expect((await change(madinah, one.id, { roomType: 'suite' })).status).toBe(400);
  });

  it('someone who paid for another type, or a man and a woman, are accepted: the page warns', async () => {
    const { madinah, ids } = await trip([['رجل', 'male']], [['امرأة', 'female', { roomType: 'double' }]]);
    expect((await add(madinah, 'quad', Object.values(ids))).status).toBe(201);
  });

  it('those without a bed fit in a full room; a grown person without a sex on file fits nowhere', async () => {
    const { pkg, madinah, ids, customers } = await trip([
      ['الأب', 'male', { roomType: 'double' }], ['الأم', 'female', { roomType: 'double' }],
      ['البنت', null, { kind: 'child_no_bed', dateOfBirth: '2022-06-01' }], ['الرضيع', null, { kind: 'infant', dateOfBirth: '2025-06-01' }],
      ['الجد', null], ['الخال', null, { kind: 'child_bed', dateOfBirth: '2010-06-01' }],
    ]);
    const [room] = (await add(madinah, 'double', [ids['الأب'], ids['الأم'], ids['البنت'], ids['الرضيع']])).json as Room[];
    expect(room.pilgrimIds).toHaveLength(4);
    for (const who of ['الجد', 'الخال']) {
      const refused = await add(madinah, 'quad', [ids[who]]);
      expect(refused.status).toBe(400);
      expect(refused.json.message).toContain(who);
    }
    // Nothing was added by the refused ones.
    expect((await read(pkg)).rooms).toHaveLength(1);
    await api.patch(`/customers/${customers['الجد']}`, a.token, { gender: 'male' });
    expect((await add(madinah, 'quad', [ids['الجد']])).status).toBe(201);
  });
});

describe('the proposal', () => {
  const propose = (stay: string, token = a.token) => api.post(`/umrah/stays/${stay}/proposal`, token);

  it('finds a room for those who have none, and moves nobody', async () => {
    const { pkg, madinah, makkah, ids, customers } = await trip(
      [['زوج', 'male', { roomType: 'double' }], ['زوجة', 'female', { roomType: 'double' }]],
      [['أم الطفل', 'female'], ['ولد', 'male', { kind: 'child_bed', dateOfBirth: '2019-06-01' }], ['رضيعة', 'female', { kind: 'infant', dateOfBirth: '2026-06-01' }]],
      [['صديقة', 'female']], [['شاب', 'male']], [['مجهول', null]],
    );
    // Staff began: one man in a quad, and the third place of the list is free.
    const [men] = (await add(madinah, 'quad', [ids['شاب']])).json as Room[];
    await change(madinah, men.id, { number: '7' });

    const res = await propose(madinah);
    expect(res.status).toBe(200);
    expect(res.json).toMatchObject([
      { id: men.id, position: 1, number: '7', roomType: 'quad' }, { position: 2, roomType: 'double', number: null }, { position: 3, roomType: 'quad' },
    ]);
    expect(inside(res.json)).toEqual([
      [ids['شاب']], [ids['زوج'], ids['زوجة']].sort(), [ids['أم الطفل'], ids['ولد'], ids['رضيعة'], ids['صديقة']].sort(),
    ]);
    // Asked again, it changes nothing; the other hotel is untouched.
    expect((await propose(madinah)).json).toEqual(res.json);
    expect((await read(pkg)).rooms.every((r: Room) => r.stayId === madinah)).toBe(true);

    // Once his sex is known he joins the other man.
    await api.patch(`/customers/${customers['مجهول']}`, a.token, { gender: 'male' });
    expect(inside((await propose(madinah)).json)[0]).toEqual([ids['شاب'], ids['مجهول']].sort());
    expect((await propose(makkah, b.token)).status).toBe(404);
  });

  it('follows the child age of the agency', async () => {
    const { madinah, ids } = await trip([['والدة', 'female'], ['ابن العاشرة', 'male', { kind: 'child_bed', dateOfBirth: '2017-01-01' }]], [['جار', 'male']]);
    const settings = (childAgeLimit: number) => api.patch('/settings', a.token, { childAgeLimit });
    expect((await settings(8)).status).toBe(200);
    // Too old for his mother's room: he goes with the other man.
    expect(inside((await propose(madinah)).json)).toEqual([[ids['ابن العاشرة'], ids['جار']].sort(), [ids['والدة']]]);
    expect((await settings(12)).status).toBe(200);
    await api.del(`/umrah/stays/${madinah}/rooms`, a.token);
    expect(inside((await propose(madinah)).json)).toEqual([[ids['والدة'], ids['ابن العاشرة']].sort(), [ids['جار']]]);
  });

  it('starts a hotel again when asked to, and says so in the log', async () => {
    const { pkg, madinah, ids } = await trip([['رجل أول', 'male']], [['رجل ثان', 'male']]);
    await rename(pkg, 'عمرة الإعادة');
    const [first] = (await add(madinah, 'double', [ids['رجل أول']])).json as Room[];
    await add(madinah, 'triple', [ids['رجل ثان']]);
    // Both have a room, not the one they paid for: nobody is moved.
    expect((await propose(madinah)).json).toHaveLength(2);

    const again = await api.post(`/umrah/stays/${madinah}/proposal`, a.token, { again: true });
    expect(again.json).toMatchObject([{ position: 1, roomType: 'quad' }]);
    expect(again.json[0].id).not.toBe(first.id);
    expect(inside(again.json)).toEqual([[ids['رجل أول'], ids['رجل ثان']].sort()]);
    // Only what was removed is recorded.
    await eventually(async () => expect(await logs('عمرة الإعادة')).toEqual(['حُذفت الغرف (2) وأُعيد التوزيع الآلي: المدينة المنورة - عمرة الإعادة']));
    expect((await api.post(`/umrah/stays/${madinah}/proposal`, a.token, { again: 'yes' })).status).toBe(400);
  });

  it('two colleagues asking at once do not make two rooms for one person', async () => {
    const { pkg, madinah } = await trip([['مزدوج1', 'male'], ['مزدوج2', 'female']]);
    await Promise.all([propose(madinah), propose(madinah), propose(madinah)]);
    expect((await read(pkg)).rooms.map((r: Room) => r.pilgrimIds.length)).toEqual([1, 1]);
  });
});

describe('from one hotel to the next', () => {
  it('copies the rooms and the people, not the numbers, in place of what was there', async () => {
    const { pkg, madinah, makkah, ids } = await trip([['ف1', 'female'], ['ف2', 'female']], [['ر1', 'male']]);
    const copy = (to: string, fromStayId: string) => api.post(`/umrah/stays/${to}/copy`, a.token, { fromStayId });
    expect((await copy(makkah, madinah)).status).toBe(400); // nothing to copy
    const [women] = (await add(madinah, 'quad', [ids['ف1'], ids['ف2']])).json as Room[];
    await add(madinah, 'double', [ids['ر1']]);
    await change(madinah, women.id, { number: '12' });

    const first = await copy(makkah, madinah);
    expect(first.status).toBe(200);
    expect(first.json).toMatchObject([{ stayId: makkah, position: 1, roomType: 'quad', number: null }, { position: 2, roomType: 'double' }]);
    expect(inside(first.json)).toEqual([[ids['ف1'], ids['ف2']].sort(), [ids['ر1']]]);
    // The first hotel keeps its own.
    expect((await read(pkg)).rooms.filter((r: Room) => r.stayId === madinah)).toMatchObject([{ id: women.id, number: '12' }, {}]);

    await move(makkah, null, [ids['ر1']]);
    expect(inside((await copy(makkah, madinah)).json)[1]).toEqual([ids['ر1']]);
    expect((await copy(makkah, makkah)).status).toBe(404);
    const other = await trip([['غريب', 'male']]);
    expect((await copy(makkah, other.madinah)).status).toBe(404);
  });

  it('starts again; only what is lost goes to the activity log', async () => {
    const { pkg, madinah, ids } = await trip([['نزيل', 'male']]);
    await rename(pkg, 'عمرة الحذف');
    const clear = () => api.del(`/umrah/stays/${madinah}/rooms`, a.token);
    expect((await clear()).json).toEqual([]);
    await add(madinah, 'quad', [ids['نزيل']]);
    expect((await clear()).json).toEqual([]);
    await eventually(async () => expect(await logs('عمرة الحذف')).toEqual(['حُذفت كل الغرف (1): المدينة المنورة - عمرة الحذف']));
    // The copy of the test above.
    await eventually(async () => expect(await logs('عمرة الغرف')).toContain('استُبدلت الغرف (2) بنسخة من فندق آخر: مكة المكرمة - عمرة الغرف'));
  });
});

describe('when the programme changes', () => {
  it('a child who now needs a bed leaves the rooms that are full, only those', async () => {
    const { pkg, madinah, makkah, ids } = await trip([
      ['أب', 'male', { roomType: 'double' }], ['أم', 'female', { roomType: 'double' }], ['طفل', 'male', { kind: 'child_no_bed', dateOfBirth: '2022-06-01' }],
    ]);
    const all = Object.values(ids);
    await add(madinah, 'double', all);
    await add(makkah, 'triple', all);
    expect((await api.patch(`/umrah/pilgrims/${ids['طفل']}`, a.token, { kind: 'child_bed' })).status).toBe(200);
    expect((await read(pkg)).rooms.map((r: Room) => r.pilgrimIds.length)).toEqual([2, 3]);
    // Another type paid for keeps the place.
    expect((await api.patch(`/umrah/pilgrims/${ids['أم']}`, a.token, { roomType: 'quad' })).status).toBe(200);
    expect((await read(pkg)).rooms.map((r: Room) => r.pilgrimIds.length)).toEqual([2, 3]);
  });

  it('who withdraws leaves their bed', async () => {
    const { pkg, madinah, ids } = await trip([['باق', 'male'], ['منسحب', 'male']]);
    await add(madinah, 'double', Object.values(ids));
    const [{ id }] = (await read(pkg)).bookings;
    expect((await api.post(`/umrah/bookings/${id}/withdraw`, a.token, { pilgrimIds: [ids['منسحب']], refundAmount: 0 })).status).toBeLessThan(300);
    expect((await read(pkg)).rooms[0].pilgrimIds).toEqual([ids['باق']]);
  });

  it('a hotel is not removed with people in its rooms, and an edit keeps the rooms', async () => {
    const { pkg, madinah, makkah, ids } = await trip([['مقيم', 'male']]);
    await add(madinah, 'quad', [ids['مقيم']]);
    await add(makkah, 'quad'); // nobody in it
    const save = (stays: object[]) => api.patch(`/umrah/${pkg}`, a.token, { stays });
    const refused = await save([{ id: makkah, city: 'makkah' }]);
    expect(refused.status).toBe(409);
    expect((await save([{ id: madinah, city: 'madinah', hotel: 'آخر' }])).status).toBe(200);
    expect((await read(pkg)).rooms).toMatchObject([{ stayId: madinah, pilgrimIds: [ids['مقيم']] }]);
  });
});

describe('who may', () => {
  it('nobody from another agency, and nobody of another programme', async () => {
    const { madinah, ids } = await trip([['زبون', 'male']]);
    const other = await trip([['آخر', 'male']]);
    const [room] = (await add(madinah, 'quad')).json as Room[];
    expect((await add(madinah, 'quad', undefined, b.token)).status).toBe(404);
    expect((await api.del(`/umrah/stays/${madinah}/rooms/${room.id}`, b.token)).status).toBe(404);
    expect((await api.post(`/umrah/stays/${madinah}/copy`, b.token, { fromStayId: other.madinah })).status).toBe(404);
    expect((await move(madinah, room.id, [other.ids['آخر']])).status).toBe(404);
    expect((await move(other.madinah, room.id, [other.ids['آخر']])).status).toBe(404); // a room of another hotel
    expect((await move(madinah, room.id, [ids['زبون']])).status).toBe(200);
    expect((await add(madinah, 'suite')).status).toBe(400);
    expect((await move(madinah, room.id, [])).status).toBe(400);
  });

  it('two colleagues never put too many people in one room', async () => {
    const names = ['ت1', 'ت2', 'ت3', 'ت4', 'ت5', 'ت6'];
    const { pkg, madinah, ids } = await trip(names.map((name): Person => [name, 'male']));
    const [room] = (await add(madinah, 'double')).json as Room[];
    const all = await Promise.all(names.map((name) => move(madinah, room.id, [ids[name]])));
    expect(all.map(({ status }) => status).sort()).toEqual([200, 200, 409, 409, 409, 409]);
    expect((await read(pkg)).rooms[0].pilgrimIds).toHaveLength(2);
    // New rooms at the same moment get a place each.
    const added = await Promise.all([1, 2, 3].map(() => add(madinah, 'quad')));
    expect(added.map(({ status }) => status)).toEqual([201, 201, 201]);
  });
});
