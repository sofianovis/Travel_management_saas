/**
 * Umrah flights (phase 2, piece 3, step A): a flight is entered once, several
 * programmes travel on it, follow its dates and share its seats, even when
 * two of them sell the last ones at the same moment.
 */
import { Api, Session, eventually, startApi } from './support/api.js';

let api: Api;
let a: Session;
let b: Session;
let employee: Session;

const OUT = { airline: 'Air Algérie', number: 'ah  5480', origin: 'ALG', destination: 'JED', date: '2027-02-20', departureTime: '21:30', arrivalTime: '04:10', arrivalDays: 1 };
const BACK = { airline: 'Air Algérie', number: 'AH 5481', origin: 'MED', destination: 'ALG', date: '2027-03-06', departureTime: '09:00', arrivalTime: '13:00' };
const flightBody = (over: object = {}) => ({ seats: 5, notes: '', outbound: [OUT], return: [BACK], ...over });
const newFlight = async (over: object = {}) => (await api.post('/umrah/flights', a.token, flightBody(over))).json.id as string;
const put = (id: string, over: object = {}, token = a.token) => api.call('PUT', `/umrah/flights/${id}`, token, flightBody(over));
const flights = async (query = '') => (await api.get(`/umrah/flights${query}`, a.token)).json;
const flightOf = async (id: string) => (await flights()).find((f: { id: string }) => f.id === id);

const newPackage = (over: object = {}) => api.post('/umrah', a.token, { name: 'عمرة', status: 'open', capacity: 10, priceQuad: 1000, priceInfant: 100, ...over });
const detail = async (id: string) => (await api.get(`/umrah/${id}`, a.token)).json;
const newCustomer = async (name: string) => (await api.post('/customers', a.token, { name })).json.id as string;
const newCustomers = (...names: string[]) => Promise.all(names.map(newCustomer));
const book = (pkg: string, people: string[], kind = 'adult') =>
  api.post(`/umrah/${pkg}/bookings`, a.token, { customerId: people[0], pilgrims: people.map((customerId) => ({ customerId, roomType: 'quad', kind })) });

beforeAll(async () => {
  api = await startApi();
  a = await api.registerAgency('flights');
  b = await api.registerAgency('flights-b');
  employee = await api.addStaff(a, 'employee', a.user.branchId);
});
afterAll(() => api?.stop());

describe('a flight', () => {
  it('is stored with its planes, there and back', async () => {
    const stop = [
      { ...OUT, destination: 'IST', arrivalTime: '23:50', arrivalDays: 0 },
      { origin: 'IST', destination: 'JED', date: '2027-02-21', departureTime: '', arrivalDays: '' },
    ];
    const res = await api.post('/umrah/flights', a.token, flightBody({ outbound: stop, seats: '', notes: ' PNR ' }));
    expect(res.status).toBe(201);
    expect(res.json).toMatchObject({
      season: 1448, departure: '2027-02-20', returnDate: '2027-03-06', seats: null, taken: 0, notes: 'PNR', programmes: [],
      outbound: [
        { ...stop[0], number: 'AH 5480' },
        { airline: null, number: null, origin: 'IST', destination: 'JED', date: '2027-02-21', departureTime: null, arrivalTime: null, arrivalDays: 0 },
      ],
      return: [{ ...BACK, arrivalDays: 0 }],
    });
    expect(res.json).not.toHaveProperty('legs');
    expect((await api.del(`/umrah/flights/${res.json.id}`, a.token)).status).toBe(200);
  });

  it('refuses what cannot be flown', async () => {
    for (const wrong of [
      { outbound: [] },
      { return: undefined },
      { outbound: Array(5).fill(OUT) },
      { outbound: [{ ...OUT, arrivalDays: 0 }] }, // lands before it leaves
      { outbound: [{ ...OUT, destination: 'alg' }] },
      { outbound: [{ ...OUT, date: '2027-02-31' }] },
      { outbound: [{ ...OUT, date: '0002-02-20' }] },
      { outbound: [{ ...OUT, origin: ' ' }] },
      { outbound: [{ ...OUT, departureTime: '25:00' }] },
      { outbound: [{ ...OUT, arrivalDays: 3 }] },
      { return: [{ ...BACK, date: '2027-02-20' }] },
      { seats: 0 },
      { seats: 1001 },
    ]) {
      expect((await api.post('/umrah/flights', a.token, flightBody(wrong))).status, JSON.stringify(wrong)).toBe(400);
    }
    expect(await flights()).toEqual([]);
  });

  it('is entered by those who manage programmes, and seen by all', async () => {
    const id = await newFlight();
    expect((await api.post('/umrah/flights', employee.token, flightBody())).status).toBe(403);
    expect((await put(id, {}, employee.token)).status).toBe(403);
    expect((await api.del(`/umrah/flights/${id}`, employee.token)).status).toBe(403);
    expect((await api.get('/umrah/flights', employee.token)).json).toHaveLength(1);
    await api.del(`/umrah/flights/${id}`, a.token);
  });

  it("another agency cannot see, change, delete or use it", async () => {
    const id = await newFlight();
    expect((await api.get('/umrah/flights', b.token)).json).toEqual([]);
    expect((await put(id, {}, b.token)).status).toBe(404);
    expect((await api.del(`/umrah/flights/${id}`, b.token)).status).toBe(404);
    expect((await api.post('/umrah', b.token, { name: 'x', flightId: id })).status).toBe(400);
    const own = (await api.post('/umrah', b.token, { name: 'x' })).json.id;
    expect((await api.patch(`/umrah/${own}`, b.token, { flightId: id })).status).toBe(400);
    expect(await flightOf(id)).toMatchObject({ programmes: [] });
    await api.del(`/umrah/flights/${id}`, a.token);
  });

  it('is found by season and by day, in the order they leave', async () => {
    const dates = (out: string, back: string) => ({ outbound: [{ ...OUT, date: out }], return: [{ ...BACK, date: back }] });
    const late = await newFlight(dates('2027-08-10', '2027-08-20'));
    const early = await newFlight(dates('2027-01-05', '2027-01-15'));
    const ids = async (query: string) => (await flights(query)).map((f: { id: string }) => f.id);
    expect(await ids('')).toEqual([early, late]);
    expect(await ids('?season=1449')).toEqual([late]);
    expect(await ids('?from=2027-01-05')).toEqual([early, late]);
    expect(await ids('?from=2027-01-06')).toEqual([late]);
    // The page offers the seasons that have flights, even without a programme yet.
    expect((await api.get('/umrah/seasons', a.token)).json).toEqual([1449, 1448]);
    for (const id of [late, early]) await api.del(`/umrah/flights/${id}`, a.token);
  });
});

describe('a programme on a flight', () => {
  let flight: string;
  let pkg: string;
  const TRIP = {
    airline: 'Air Algérie', departure: '2027-02-20', departureTime: '21:30', departurePort: 'ALG',
    arrivalPort: 'JED', returnDate: '2027-03-06', returnTime: '09:00',
  };

  it('takes its dates, times and airports, whatever is typed', async () => {
    flight = await newFlight();
    const res = await newPackage({ flightId: flight, departure: '2027-05-01', returnDate: '2027-05-10', airline: 'أخرى', stays: [{ city: 'makkah', arrival: '2027-02-21', nights: 7 }] });
    expect(res.json).toMatchObject({ ...TRIP, season: 1448, freeSeats: 5, flight: { id: flight, seats: 5, taken: 0, outbound: [{ number: 'AH 5480' }], return: [{ number: 'AH 5481' }] } });
    pkg = res.json.id;
    expect((await api.patch(`/umrah/${pkg}`, a.token, { departure: '2027-05-01', airline: 'أخرى', guideName: 'المشرف', guidePhone: '0550 11 22 33', guidePhoneSaudi: '0501234567' })).json)
      .toMatchObject({ ...TRIP, guideName: 'المشرف', guidePhone: '0550 11 22 33', guidePhoneSaudi: '0501234567' });
    // Hotels must suit the flight.
    expect((await newPackage({ flightId: flight, stays: [{ city: 'makkah', arrival: '2027-02-19', nights: 2 }] })).status).toBe(400);
  });

  it('is found by the flight number, and named on the flight', async () => {
    expect((await api.get('/umrah?search=5480', a.token)).json).toMatchObject({ total: 1, items: [{ id: pkg, flight: { id: flight } }] });
    expect((await flightOf(flight)).programmes).toEqual([{ id: pkg, name: 'عمرة', status: 'open', booked: 0, infants: 0, problem: null }]);
  });

  it('follows a change made by the airline, and says which hotel no longer fits', async () => {
    const res = await put(flight, { outbound: [{ ...OUT, date: '2027-02-22', departureTime: '10:00', arrivalTime: '16:00', arrivalDays: 0 }] });
    expect(res).toMatchObject({ status: 200, json: { departure: '2027-02-22', programmes: [{ id: pkg, problem: expect.stringContaining('الفندق 1') }] } });
    expect(await detail(pkg)).toMatchObject({ departure: '2027-02-22', departureTime: '10:00' });
    // Closing it stays possible; its hotels are corrected on the next edit.
    expect((await api.patch(`/umrah/${pkg}`, a.token, { status: 'closed' })).status).toBe(200);
    expect((await api.patch(`/umrah/${pkg}`, a.token, { status: 'open', stays: [{ city: 'makkah', arrival: '2027-02-22', nights: 7 }] })).status).toBe(200);
    expect((await flightOf(flight)).programmes[0].problem).toBeNull();
    await eventually(async () => {
      const log = (await api.get('/activity', a.token)).json.items.find((e: { action: string }) => e.action === 'تعديل رحلة جوية');
      expect(log?.details).toContain('2027-02-22 10:00-16:00');
    });
  });

  it('keeps the flight while a programme uses it, and the dates once it leaves', async () => {
    expect((await api.del(`/umrah/flights/${flight}`, a.token)).status).toBe(409);
    await expect(api.db.query('DELETE FROM "UmrahFlight" WHERE id = $1', [flight])).rejects.toThrow(/UmrahPackage_flightId_fkey/);
    const left = await api.patch(`/umrah/${pkg}`, a.token, { flightId: null, returnTime: '11:00' });
    expect(left.json).toMatchObject({ flightId: null, flight: null, departure: '2027-02-22', returnTime: '11:00', freeSeats: 10 });
    expect((await api.del(`/umrah/flights/${flight}`, a.token)).status).toBe(200);
    expect(await flightOf(flight)).toBeUndefined();
  });
});

describe('seats shared by the programmes of a flight', () => {
  let flight: string;
  let economy: string;
  let vip: string;

  beforeAll(async () => {
    flight = await newFlight({ seats: 5 });
    [economy, vip] = (await Promise.all([newPackage({ name: 'اقتصادي', flightId: flight }), newPackage({ name: 'VIP', flightId: flight })])).map((r) => r.json.id);
  });

  it('are counted together, without the infants', async () => {
    expect((await book(economy, await newCustomers('ا1', 'ا2', 'ا3'))).status).toBe(201);
    expect((await book(economy, [await newCustomer('رضيع')], 'infant')).status).toBe(201);
    expect(await detail(vip)).toMatchObject({ booked: 0, freeSeats: 2, flight: { taken: 3 } });
    const stats = (await api.get('/umrah/stats?season=1448', a.token)).json;
    expect(stats.freeSeats).toBe(2 + 10); // the plane's once, and the programme left without a flight
  });

  it('the last ones go to one programme only, even when both sell them at once', async () => {
    const [x, y] = await Promise.all([newCustomers('س1', 'س2'), newCustomers('ص1', 'ص2')]);
    const replies = await Promise.all([book(economy, x), book(vip, y)]);
    expect(replies.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(replies.find((r) => r.status === 409)?.json.message).toContain('الطائرة');
    expect((await flightOf(flight)).taken).toBe(5);
  });

  it('a full plane still takes an infant, who cannot become a child', async () => {
    const infant = await newCustomer('رضيع آخر');
    expect((await book(vip, [infant], 'infant')).status).toBe(201);
    const line = (await detail(vip)).pilgrims.find((p: { customerId: string }) => p.customerId === infant);
    expect((await api.patch(`/umrah/pilgrims/${line.id}`, a.token, { kind: 'child_bed' })).status).toBe(409);
  });

  it('cannot be fewer than those sold; a programme joins only with enough left', async () => {
    expect((await put(flight, { seats: 4 })).status).toBe(400);
    const other = (await newPackage({ name: 'آخر' })).json.id;
    await book(other, await newCustomers('ع1', 'ع2'));
    expect(await api.patch(`/umrah/${other}`, a.token, { flightId: flight })).toMatchObject({ status: 409, json: { message: expect.stringContaining('0') } });
    expect((await put(flight, { seats: 7 })).status).toBe(200);
    expect((await api.patch(`/umrah/${other}`, a.token, { flightId: flight })).json).toMatchObject({ freeSeats: 0, flight: { taken: 7 } });
    // Not counted any more: each programme sells its own seats.
    expect((await put(flight, { seats: null })).status).toBe(200);
    expect((await detail(other)).freeSeats).toBe(8);
  });

  it('a flight moved while programmes sell and change flights blocks nobody', async () => {
    const second = await newFlight({ seats: 100 });
    const people = await newCustomers('ز1', 'ز2', 'ز3', 'ز4');
    const replies = await Promise.all([
      ...people.map((person, i) => book(i % 2 ? economy : vip, [person])),
      put(flight, { seats: 90 }),
      put(second, { seats: 90 }),
      api.patch(`/umrah/${economy}`, a.token, { flightId: second }),
      api.patch(`/umrah/${vip}`, a.token, { capacity: 20 }),
    ]);
    // 409: the programme changed flights just before; the same request then works.
    for (const { status } of replies) expect([200, 201, 409]).toContain(status);
    const all = await flights();
    const onAll = await Promise.all([economy, vip].map(detail));
    for (const pkg of onAll) expect(all.find((f: { id: string }) => f.id === pkg.flight.id).programmes.map((p: { id: string }) => p.id)).toContain(pkg.id);
  });
});

it('the platform can delete an agency with its flights and programmes', async () => {
  const id = (await api.post('/umrah/flights', b.token, flightBody())).json.id;
  expect((await api.post('/umrah', b.token, { name: 'مع رحلة', flightId: id })).status).toBe(201);
  await api.db.query('DELETE FROM "Agency" WHERE id = $1', [b.user.agencyId]);
  const { rowCount } = await api.db.query('SELECT 1 FROM "UmrahFlightLeg" WHERE "flightId" = $1', [id]);
  expect(rowCount).toBe(0);
});
