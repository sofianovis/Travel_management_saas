/**
 * The append-only ledger (roadmap step 9): booking and Umrah money always
 * matches the finance entries, corrections append instead of rewriting,
 * automatic entries are locked on the finance page, and cash lands in the
 * open till shift.
 */
import { Api, businessToday, ledgerFor, netOf, Session, startApi } from './support/api.js';

let api: Api;
let a: Session;

beforeAll(async () => {
  api = await startApi();
  a = await api.registerAgency('ledger');
});
afterAll(() => api?.stop());

describe('booking payments', () => {
  let id: string;

  it('records the payment on create, dated the day received (not the travel date)', async () => {
    const res = await api.post('/bookings', a.token, { customerName: 'مسافر', type: 'طيران', date: '2027-03-01', amount: 100000, paidAmount: 50000, paymentMethod: 'بريدي موب' });
    expect(res.status).toBe(201);
    id = res.json.id;
    const rows = await ledgerFor(api, id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ type: 'دخل', amount: '50000.00', source: 'booking', bookingId: id, method: 'BaridiMob', date: businessToday(), branchId: a.user.branchId });
  });

  it('appends income for an increase and a refund for a decrease', async () => {
    expect((await api.patch(`/bookings/${id}`, a.token, { paidAmount: 80000 })).status).toBe(200);
    await api.patch(`/bookings/${id}`, a.token, { paidAmount: 30000 });
    const rows = await ledgerFor(api, id);
    expect(rows.map((r) => [r.type, r.amount])).toEqual([
      ['دخل', '50000.00'],
      ['دخل', '30000.00'],
      ['مصروف', '50000.00'],
    ]);
    expect(rows[2].category).toBe('إرجاع أموال');
    expect(netOf(rows)).toBe(30000);
  });

  it('writes nothing when the amount does not change', async () => {
    await api.patch(`/bookings/${id}`, a.token, { notes: 'بدون تغيير المبلغ' });
    expect(await ledgerFor(api, id)).toHaveLength(3);
  });

  it('refuses paid > price', async () => {
    expect((await api.patch(`/bookings/${id}`, a.token, { paidAmount: 100001 })).status).toBe(400);
  });

  it('locks automatic entries on the finance page; manual ones stay editable', async () => {
    const auto = (await api.db.query('SELECT id FROM "FinanceTransaction" WHERE ref = $1 LIMIT 1', [id])).rows[0].id;
    const del = await api.del(`/finance/${auto}`, a.token);
    expect(del.status).toBe(409);
    expect(del.json.message).toMatch(/الحجز/);
    expect((await api.patch(`/finance/${auto}`, a.token, { amount: 1 })).status).toBe(409);

    const manual = await api.post('/finance', a.token, { type: 'مصروف', category: 'أخرى', amount: 100, date: businessToday() });
    expect(manual.json.source).toBe('manual');
    expect((await api.del(`/finance/${manual.json.id}`, a.token)).status).toBe(200);
  });

  it('records a refund when a paid booking is deleted, keeping the history', async () => {
    expect((await api.del(`/bookings/${id}`, a.token)).status).toBe(200);
    const rows = await ledgerFor(api, id);
    expect(rows).toHaveLength(4);
    expect(rows[3]).toMatchObject({ type: 'مصروف', amount: '30000.00' });
    expect(netOf(rows)).toBe(0);
    expect(rows.every((r) => r.bookingId === null)).toBe(true);
  });
});

describe('till shifts', () => {
  it('links cash payments and refunds to the open shift and counts them at close', async () => {
    const shift = (await api.post('/shifts/open', a.token, { startingCash: 1000 })).json;
    const bk = (await api.post('/bookings', a.token, { customerName: 'نقدي', type: 'فيزا', amount: 5000, paidAmount: 5000, paymentMethod: 'نقداً' })).json;
    await api.patch(`/bookings/${bk.id}`, a.token, { paidAmount: 3000 });
    let rows = await ledgerFor(api, bk.id);
    expect(rows.every((r) => r.shiftId === shift.id && r.method === 'Cash')).toBe(true);

    const closed = (await api.patch(`/shifts/${shift.id}/close`, a.token, { actualEndingCash: 4000 })).json;
    expect(closed.expectedEndingCash).toBe(4000); // 1000 + 5000 - 2000
    expect(closed.discrepancy).toBe(0);

    // After closing, edits still work and never touch the closed shift.
    await api.patch(`/bookings/${bk.id}`, a.token, { paidAmount: 5000 });
    rows = await ledgerFor(api, bk.id);
    expect(rows).toHaveLength(3);
    expect(rows[0].shiftId).toBe(shift.id);
    expect(rows[2].shiftId).toBeNull();
  });
});

describe('Umrah money', () => {
  it('refunds a pilgrim removed from the manifest', async () => {
    const pkg = (await api.post('/umrah', a.token, { name: 'برنامج دفتر', prices: { quad: 150000 } })).json;
    const pil = (await api.post(`/umrah/${pkg.id}/pilgrims`, a.token, { name: 'معتمر', pricePaid: 150000 })).json;

    const blocked = await api.del(`/umrah/${pkg.id}`, a.token);
    expect(blocked.status).toBe(409);
    expect(blocked.json.message).toMatch(/معتمر/);

    const removed = await api.del(`/umrah/${pkg.id}/pilgrims/${pil.id}`, a.token);
    expect(removed.status).toBe(200);
    expect(removed.json.id).toBe(pil.id);
    const rows = await ledgerFor(api, pil.id);
    expect(rows).toHaveLength(2);
    expect(netOf(rows)).toBe(0);
    expect(rows.every((r) => r.source === 'umrah')).toBe(true);

    expect((await api.del(`/umrah/${pkg.id}`, a.token)).status).toBe(200);
    expect((await api.del(`/umrah/${pkg.id}`, a.token)).status).toBe(404);
  });
});
