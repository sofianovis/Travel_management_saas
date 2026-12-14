/**
 * Umrah packages and pilgrims (audit B3, B4, B5): server-side prices,
 * capacity, blacklist, refunds and the package delete rule.
 */
import { Api, Session, startApi } from './support/api.js';

let api: Api;
let a: Session;

const pkgPayload = (over: object = {}) => ({
  name: 'عمرة اختبار', status: 'مفتوح للتسجيل', departure: '2027-02-20', returnDate: '2027-03-06', capacity: 2,
  departurePort: '', arrivalPort: '', guideName: '', prices: { quad: 100000, triple: 120000, double: 0 }, costs: { flight: 0, hotel: 0, visa: 0 }, ...over,
});

beforeAll(async () => {
  api = await startApi();
  a = await api.registerAgency('umrah');
});
afterAll(() => api?.stop());

describe('an Umrah package', () => {
  let pkg: string;
  let shiftId: string;
  const c = {} as Record<'first' | 'second' | 'blocked' | 'unpaid', { id: string; name: string }>;
  let firstPilgrim: string;

  beforeAll(async () => {
    c.first = (await api.post('/customers', a.token, { name: 'معتمر أول', dateOfBirth: '1980-05-01', passport: 'P111' })).json;
    c.second = (await api.post('/customers', a.token, { name: 'معتمر ثان' })).json;
    c.blocked = (await api.post('/customers', a.token, { name: 'محظور', tags: ['محظور (Blacklist)'] })).json;
    c.unpaid = (await api.post('/customers', a.token, { name: 'غير مدفوع' })).json;
    shiftId = (await api.post('/shifts/open', a.token, { startingCash: 0 })).json.id;
  });

  it('refuses a return before departure; creates and reads back', async () => {
    expect((await api.post('/umrah', a.token, pkgPayload({ returnDate: '2027-01-01' }))).status).toBe(400);
    const res = await api.post('/umrah', a.token, pkgPayload());
    expect(res.status).toBe(201);
    expect(res.json.prices.quad).toBe(100000);
    pkg = res.json.id;
    expect((await api.get(`/umrah/${pkg}`, a.token)).json.id).toBe(pkg);
  });

  it('refuses a blacklisted customer (409)', async () => {
    const res = await api.post(`/umrah/${pkg}/book`, a.token, { customerId: c.blocked.id, membersToBook: [c.blocked], roomType: 'quad', isPaid: true });
    expect(res.status).toBe(409);
  });

  it('charges the server price, ignores client amounts, copies the customer file', async () => {
    const res = await api.post(`/umrah/${pkg}/book`, a.token, {
      customerId: c.first.id, membersToBook: [c.first, c.second], roomType: 'quad', isPaid: true, pricePerPerson: 1, amount: 2,
    });
    expect(res.status).toBe(201);
    expect(res.json.amountCharged).toBe(200000);
    firstPilgrim = res.json.pilgrims[0].id;
    expect(res.json.pilgrims[0]).toMatchObject({ dateOfBirth: '1980-05-01', passport: 'P111' });

    const income = (await api.db.query('SELECT "shiftId", "branchId", source FROM "FinanceTransaction" WHERE "agencyId" = $1 AND category = $2', [a.user.agencyId, 'مبيعات عمرة'])).rows;
    expect(income).toEqual([{ shiftId, branchId: a.user.branchId, source: 'umrah' }]);
  });

  it('enforces capacity', async () => {
    expect((await api.post(`/umrah/${pkg}/book`, a.token, { customerId: c.unpaid.id, membersToBook: [c.unpaid], roomType: 'quad', isPaid: true })).status).toBe(409);
    expect((await api.patch(`/umrah/${pkg}`, a.token, { capacity: 1 })).status).toBe(400);
  });

  it('updates a pilgrim through the page route', async () => {
    const res = await api.patch(`/umrah/pilgrims/${firstPilgrim}`, a.token, { visaStatus: 'في السفارة' });
    expect(res.status).toBe(200);
    expect(res.json.visaStatus).toBe('في السفارة');
  });

  it('refunds what was paid, never a client amount; unpaid pilgrims refund nothing', async () => {
    const cancel = await api.post(`/umrah/${pkg}/cancel-booking`, a.token, { pilgrimId: firstPilgrim, amountToRefund: 999999 });
    expect(cancel.status).toBe(201);
    expect(cancel.json.refundedAmount).toBe(100000);

    const unpaid = await api.post(`/umrah/${pkg}/book`, a.token, { customerId: c.unpaid.id, membersToBook: [c.unpaid], roomType: 'quad', isPaid: false });
    expect(unpaid.json.amountCharged).toBe(0);
    const cancelUnpaid = await api.post(`/umrah/${pkg}/cancel-booking`, a.token, { pilgrimId: unpaid.json.pilgrims[0].id });
    expect(cancelUnpaid.json.refundedAmount).toBe(0);
  });

  it('the till matches: 200 000 in - 100 000 refunded', async () => {
    const closed = (await api.patch(`/shifts/${shiftId}/close`, a.token, { actualEndingCash: 100000 })).json;
    expect(closed).toMatchObject({ expectedEndingCash: 100000, discrepancy: 0 });
  });

  it('cannot be deleted while pilgrims remain; can once emptied', async () => {
    expect((await api.del(`/umrah/${pkg}`, a.token)).status).toBe(409);
    for (const p of (await api.get(`/umrah/${pkg}`, a.token)).json.pilgrims) {
      await api.post(`/umrah/${pkg}/cancel-booking`, a.token, { pilgrimId: p.id });
    }
    expect((await api.del(`/umrah/${pkg}`, a.token)).status).toBe(200);
    expect((await api.get(`/umrah/${pkg}`, a.token)).status).toBe(404);
  });
});
