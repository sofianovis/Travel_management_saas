/**
 * Tenant isolation (audit S2, S3, S7): an agency can never read, change or
 * delete another agency's records, nor point its own records at another
 * agency's customers, branches or packages. Every refusal is a 404 (or 400
 * for a reference in a body), so ids of other agencies cannot be probed.
 */
import { Api, Session, startApi } from './support/api.js';

let api: Api;
let a: Session;
let b: Session;

/** One record of each kind, owned by agency A. */
const owned = {} as { customer: string; booking: string; finance: string; shift: string; pkg: string; pilgrim: string; umrahBooking: string; flight: string };

const flight = {
  outbound: [{ origin: 'ALG', destination: 'JED', date: '2027-02-20' }],
  return: [{ origin: 'JED', destination: 'ALG', date: '2027-03-06' }],
};

beforeAll(async () => {
  api = await startApi();
  a = await api.registerAgency('a');
  b = await api.registerAgency('b');

  owned.customer = (await api.post('/customers', a.token, { name: 'عميل أ' })).json.id;
  owned.booking = (await api.post('/bookings', a.token, { customerName: 'عميل أ', type: 'flight', amount: 1000 })).json.id;
  owned.finance = (await api.post('/finance', a.token, { type: 'income', category: 'other_income', amount: 50, date: '2026-12-13' })).json.id;
  owned.shift = (await api.post('/shifts/open', a.token, { startingCash: 0 })).json.id;
  owned.flight = (await api.post('/umrah/flights', a.token, flight)).json.id;
  owned.pkg = (await api.post('/umrah', a.token, { name: 'عمرة أ', status: 'open', capacity: 5, priceQuad: 1000, flightId: owned.flight })).json.id;
  owned.umrahBooking = (await api.post(`/umrah/${owned.pkg}/bookings`, a.token, {
    customerId: owned.customer, pilgrims: [{ customerId: owned.customer, roomType: 'quad' }],
  })).json.id;
  owned.pilgrim = (await api.get(`/umrah/${owned.pkg}`, a.token)).json.pilgrims[0].id;
});
afterAll(() => api?.stop());

describe("another agency cannot touch A's records", () => {
  const cases: Array<[string, () => [string, string, unknown?]]> = [
    ['GET customer', () => ['GET', `/customers/${owned.customer}`]],
    ['PATCH customer', () => ['PATCH', `/customers/${owned.customer}`, { notes: 'x' }]],
    ['DELETE customer', () => ['DELETE', `/customers/${owned.customer}`]],
    ['GET booking', () => ['GET', `/bookings/${owned.booking}`]],
    ['PATCH booking', () => ['PATCH', `/bookings/${owned.booking}`, { notes: 'x' }]],
    ['booking payment', () => ['POST', `/bookings/${owned.booking}/payments`, { direction: 'payment', amount: 1, method: 'Cash' }]],
    ['booking cancel', () => ['POST', `/bookings/${owned.booking}/cancel`, { refundAmount: 0 }]],
    ['DELETE booking', () => ['DELETE', `/bookings/${owned.booking}`]],
    ['GET finance entry', () => ['GET', `/finance/${owned.finance}`]],
    ['PATCH finance entry', () => ['PATCH', `/finance/${owned.finance}`, { notes: 'x' }]],
    ['VOID finance entry', () => ['POST', `/finance/${owned.finance}/void`, { reason: 'xxx' }]],
    ['SETTLE finance entry', () => ['POST', `/finance/${owned.finance}/settle`, { outcome: 'bounced' }]],
    ['close shift', () => ['PATCH', `/shifts/${owned.shift}/close`, { actualEndingCash: 0 }]],
    ['GET Umrah package', () => ['GET', `/umrah/${owned.pkg}`]],
    ['PATCH Umrah package', () => ['PATCH', `/umrah/${owned.pkg}`, { name: 'x' }]],
    ['DELETE Umrah package', () => ['DELETE', `/umrah/${owned.pkg}`]],
    ['PATCH Umrah flight', () => ['PATCH', `/umrah/flights/${owned.flight}`, flight]],
    ['DELETE Umrah flight', () => ['DELETE', `/umrah/flights/${owned.flight}`]],
    ['PATCH pilgrim', () => ['PATCH', `/umrah/pilgrims/${owned.pilgrim}`, { busNumber: '1' }]],
    ['Umrah payment', () => ['POST', `/umrah/bookings/${owned.umrahBooking}/payments`, { direction: 'payment', amount: 1, method: 'Cash' }]],
    ['Umrah withdrawal', () => ['POST', `/umrah/bookings/${owned.umrahBooking}/withdraw`, { pilgrimIds: [owned.pilgrim], refundAmount: 0 }]],
  ];

  it.each(cases)('%s -> 404', async (_label, request) => {
    const [method, path, body] = request();
    const res = await api.call(method, path, b.token, body);
    expect(res.status).toBe(404);
  });

  it("cannot withdraw A's pilgrim through B's own booking", async () => {
    const pkgB = (await api.post('/umrah', b.token, { name: 'عمرة ب', status: 'open', priceQuad: 1 })).json.id;
    const custB = (await api.post('/customers', b.token, { name: 'معتمر ب' })).json.id;
    const bookingB = (await api.post(`/umrah/${pkgB}/bookings`, b.token, { customerId: custB, pilgrims: [{ customerId: custB, roomType: 'quad' }] })).json.id;
    const res = await api.post(`/umrah/bookings/${bookingB}/withdraw`, b.token, { pilgrimIds: [owned.pilgrim], refundAmount: 0 });
    expect(res.status).toBe(404);
    const { rowCount } = await api.db.query('SELECT 1 FROM "Pilgrim" WHERE id = $1', [owned.pilgrim]);
    expect(rowCount).toBe(1);
  });

  it("does not list A's records", async () => {
    for (const path of ['/customers', '/customers/summary', '/bookings', '/bookings/summary', '/finance', '/shifts', '/umrah', '/umrah/summary', '/umrah/bookings', '/umrah/flights', '/activity']) {
      const res = await api.get(path, b.token);
      expect(res.status, path).toBe(200);
      // Paged lists answer { items, total, ... }; the others a plain array.
      const rows = (Array.isArray(res.json) ? res.json : res.json.items) as Array<{ id: string }>;
      const ids = rows.map((r) => r.id);
      expect(ids, path).not.toContain(owned.customer);
      expect(ids, path).not.toContain(owned.booking);
      expect(ids, path).not.toContain(owned.finance);
      expect(ids, path).not.toContain(owned.pkg);
      expect(ids, path).not.toContain(owned.umrahBooking);
      expect(ids, path).not.toContain(owned.flight);
    }
    expect((await api.get('/settings/users', b.token)).json.map((u: { email: string }) => u.email)).not.toContain(a.user.email);
  });

  it('records are still intact for A', async () => {
    expect((await api.get(`/customers/${owned.customer}`, a.token)).status).toBe(200);
    expect((await api.get(`/bookings/${owned.booking}`, a.token)).status).toBe(200);
    expect((await api.get(`/finance/${owned.finance}`, a.token)).status).toBe(200);
    expect((await api.get(`/umrah/${owned.pkg}`, a.token)).json.pilgrims).toHaveLength(1);
  });
});

describe("B cannot reference A's records from its own", () => {
  it("refuses A's customer on a booking, finance entry or Umrah booking", async () => {
    expect((await api.post('/bookings', b.token, { customerName: 'x', type: 'flight', amount: 1, customerId: owned.customer })).status).toBe(400);
    expect((await api.post('/finance', b.token, { type: 'income', category: 'other_income', amount: 1, date: '2026-12-13', customerId: owned.customer })).status).toBe(400);
    const pkgB = (await api.post('/umrah', b.token, { name: 'عمرة ب', status: 'open', priceQuad: 1 })).json.id;
    const custB = (await api.post('/customers', b.token, { name: 'دافع ب' })).json.id;
    const book = (payer: string, traveller: string) =>
      api.post(`/umrah/${pkgB}/bookings`, b.token, { customerId: payer, pilgrims: [{ customerId: traveller, roomType: 'quad' }] });
    expect((await book(owned.customer, custB)).status).toBe(400);
    expect((await book(custB, owned.customer)).status).toBe(400);
  });

  it("refuses A's branch on a booking or a till shift", async () => {
    expect((await api.post('/bookings', b.token, { customerName: 'x', type: 'flight', amount: 1, branchId: a.user.branchId })).status).toBe(400);
    expect((await api.post('/shifts/open', b.token, { startingCash: 0, branchId: a.user.branchId })).status).toBe(400);
  });

  it("refuses booking onto A's package", async () => {
    const custB = (await api.post('/customers', b.token, { name: 'عميل ب' })).json.id;
    const res = await api.post(`/umrah/${owned.pkg}/bookings`, b.token, { customerId: custB, pilgrims: [{ customerId: custB, roomType: 'quad' }] });
    expect(res.status).toBe(404);
  });

  it('ignores agencyId in request bodies', async () => {
    const created = await api.post('/customers', b.token, { name: 'عميل', agencyId: a.user.agencyId });
    expect(created.json.agencyId).toBe(b.user.agencyId);
    const moved = await api.patch(`/customers/${created.json.id}`, b.token, { agencyId: a.user.agencyId });
    expect(moved.json.agencyId).toBe(b.user.agencyId);
  });

  it("cannot manage A's staff or branches", async () => {
    const emp = await api.addStaff(a, 'employee', a.user.branchId);
    expect((await api.patch(`/settings/users/${emp.user.id}`, b.token, { role: 'admin' })).status).toBe(404);
    expect((await api.del(`/settings/users/${emp.user.id}`, b.token)).status).toBe(404);
    const branchA = await api.addBranch(a, 'فرع أ');
    expect((await api.del(`/settings/branches/${branchA}`, b.token)).status).toBe(404);
  });
});
