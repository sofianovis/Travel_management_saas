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
  let reference: string;
  const rowsOf = () => ledgerFor(api, reference, a.user.agencyId);
  const move = (direction: string, amount: number, method = 'BaridiMob') =>
    api.post(`/bookings/${id}/payments`, a.token, { direction, amount, method });

  it('records the payment on create, dated the day received (not the travel date)', async () => {
    const res = await api.post('/bookings', a.token, { customerName: 'مسافر', type: 'flight', date: '2027-03-01', amount: 100000, paidAmount: 50000, paymentMethod: 'BaridiMob' });
    expect(res.status).toBe(201);
    ({ id, reference } = res.json);
    expect(res.json.paymentStatus).toBe('partial');
    const rows = await rowsOf();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ type: 'income', category: 'flight_sales', amount: '50000.00', source: 'booking', bookingId: id, method: 'BaridiMob', date: businessToday(), branchId: a.user.branchId });
  });

  it('appends income for a payment and an expense for a refund, each with its own method', async () => {
    const paid = await move('payment', 30000, 'Cash');
    expect(paid.status).toBe(200);
    expect(paid.json).toMatchObject({ paidAmount: 80000, paymentStatus: 'partial', paymentMethod: 'Cash' });
    expect((await move('refund', 50000)).json).toMatchObject({ paidAmount: 30000, paymentStatus: 'partial' });
    const rows = await rowsOf();
    expect(rows.map((r) => r.method)).toEqual(['BaridiMob', 'Cash', 'BaridiMob']);
    expect(rows.map((r) => [r.type, r.amount])).toEqual([
      ['income', '50000.00'],
      ['income', '30000.00'],
      ['expense', '50000.00'],
    ]);
    expect(rows[2].category).toBe('refunds');
    expect(netOf(rows)).toBe(30000);
  });

  it('editing the booking never moves money', async () => {
    const res = await api.patch(`/bookings/${id}`, a.token, { notes: 'بدون تغيير المبلغ', paidAmount: 1, paymentStatus: 'paid' });
    expect(res.json).toMatchObject({ paidAmount: 30000, paymentStatus: 'partial' });
    expect(await rowsOf()).toHaveLength(3);
  });

  it('refuses paying more than is due and refunding more than was paid', async () => {
    expect((await move('payment', 70000.01)).status).toBe(400);
    expect((await move('refund', 30000.01)).status).toBe(400);
    expect((await move('payment', 0)).status).toBe(400);
    expect((await move('payment', 10, 'نقداً')).status).toBe(400);
    expect(await rowsOf()).toHaveLength(3);
  });

  it('adds up payments taken at the same moment', async () => {
    const res = await api.post('/bookings', a.token, { customerName: 'متزامن', type: 'hotel', amount: 1000 });
    await Promise.all(
      Array.from({ length: 8 }, () => api.post(`/bookings/${res.json.id}/payments`, a.token, { direction: 'payment', amount: 100, method: 'CIB' })),
    );
    expect((await api.get(`/bookings/${res.json.id}`, a.token)).json.paidAmount).toBe(800);
    expect(netOf(await ledgerFor(api, res.json.reference, a.user.agencyId))).toBe(800);
  });

  it('locks automatic entries on the finance page; manual ones can be voided', async () => {
    const auto = (await api.db.query('SELECT id FROM "FinanceTransaction" WHERE "bookingId" = $1 LIMIT 1', [id])).rows[0].id;
    const del = await api.post(`/finance/${auto}/void`, a.token, { reason: 'خطأ' });
    expect(del.status).toBe(409);
    expect(del.json.message).toMatch(/الحجز/);
    expect((await api.patch(`/finance/${auto}`, a.token, { notes: 'x' })).status).toBe(409);

    const manual = await api.post('/finance', a.token, { type: 'expense', category: 'other_expense', amount: 100, date: businessToday() });
    expect(manual.json.source).toBe('manual');
    expect((await api.post(`/finance/${manual.json.id}/void`, a.token, { reason: 'خطأ' })).status).toBe(200);
  });

  it('a booking that ever had money on it is never deleted, even fully refunded', async () => {
    const refusal = async () => {
      const res = await api.del(`/bookings/${id}`, a.token);
      expect(res.status).toBe(409);
      expect(res.json.message).toContain('ألغِه');
    };
    await refusal();
    expect((await move('refund', 30000)).json).toMatchObject({ paidAmount: 0, everPaid: true });
    await refusal();
    const rows = await rowsOf();
    expect(rows).toHaveLength(4);
    expect(netOf(rows)).toBe(0);
    expect(rows.every((r) => r.bookingId === id)).toBe(true);
    // Cancelling is the way out, and the booking stays.
    expect((await api.post(`/bookings/${id}/cancel`, a.token, { refundAmount: 0 })).json).toMatchObject({ status: 'cancelled', everPaid: true });
    await refusal();
  });
});

describe('cancelling a booking', () => {
  const paidBooking = async () =>
    (await api.post('/bookings', a.token, { customerName: 'ملغي', type: 'visa', amount: 10000, paidAmount: 6000, paymentMethod: 'Cash' })).json;
  const cancel = (id: string, body: object) => api.post(`/bookings/${id}/cancel`, a.token, body);

  it('refunds the chosen part and keeps the rest as a fee', async () => {
    const b = await paidBooking();
    const res = await cancel(b.id, { refundAmount: 4000, method: 'Bank Transfer' });
    expect(res.status).toBe(200);
    expect(res.json).toMatchObject({ status: 'cancelled', paidAmount: 2000 });
    const rows = await ledgerFor(api, b.reference, a.user.agencyId);
    expect(rows[1]).toMatchObject({ type: 'expense', category: 'refunds', amount: '4000.00', method: 'Bank Transfer' });
    expect(netOf(rows)).toBe(2000);

    expect((await cancel(b.id, { refundAmount: 0 })).status).toBe(409);
    // No new money on a cancelled booking, but the fee can still be given back.
    const move = (direction: string) => api.post(`/bookings/${b.id}/payments`, a.token, { direction, amount: 500, method: 'Cash' });
    expect((await move('payment')).status).toBe(409);
    expect((await move('refund')).json.paidAmount).toBe(1500);
  });

  it('needs an explicit amount, at most what was paid, and has no other way in', async () => {
    const b = await paidBooking();
    expect((await cancel(b.id, {})).status).toBe(400);
    expect((await cancel(b.id, { refundAmount: 6001 })).status).toBe(400);
    expect((await api.patch(`/bookings/${b.id}`, a.token, { status: 'cancelled' })).status).toBe(400);
    expect((await api.get(`/bookings/${b.id}`, a.token)).json).toMatchObject({ status: 'pending', paidAmount: 6000 });
  });

  it('keeps all the money when nothing is refunded, and can be reopened', async () => {
    const b = await paidBooking();
    await cancel(b.id, { refundAmount: 0 });
    expect(await ledgerFor(api, b.reference, a.user.agencyId)).toHaveLength(1);
    const reopened = await api.patch(`/bookings/${b.id}`, a.token, { status: 'confirmed' });
    expect(reopened.json).toMatchObject({ status: 'confirmed', paidAmount: 6000, paymentStatus: 'partial' });
  });
});

describe('till shifts', () => {
  it('links cash payments and refunds to the open shift and counts them at close', async () => {
    const shift = (await api.post('/shifts/open', a.token, { startingCash: 1000 })).json;
    const bk = (await api.post('/bookings', a.token, { customerName: 'نقدي', type: 'visa', amount: 5000, paidAmount: 5000, paymentMethod: 'Cash' })).json;
    const move = (direction: string) => api.post(`/bookings/${bk.id}/payments`, a.token, { direction, amount: 2000, method: 'Cash' });
    await move('refund');
    let rows = await ledgerFor(api, bk.reference, a.user.agencyId);
    expect(rows.every((r) => r.shiftId === shift.id && r.method === 'Cash')).toBe(true);

    const closed = (await api.patch(`/shifts/${shift.id}/close`, a.token, { actualEndingCash: 4000 })).json;
    expect(closed.expectedEndingCash).toBe(4000); // 1000 + 5000 - 2000
    expect(closed.discrepancy).toBe(0);

    // After closing, payments still work and never touch the closed shift.
    await move('payment');
    rows = await ledgerFor(api, bk.reference, a.user.agencyId);
    expect(rows).toHaveLength(3);
    expect(rows[0].shiftId).toBe(shift.id);
    expect(rows[2].shiftId).toBeNull();
  });
});

describe('Umrah money', () => {
  it('refunds a withdrawn pilgrim; its entries and the package stay', async () => {
    const x = (await api.post('/customers', a.token, { name: 'معتمر' })).json.id;
    const pkg = (await api.post('/umrah', a.token, { name: 'برنامج دفتر', status: 'open', priceQuad: 150000 })).json.id;
    const bk = (await api.post(`/umrah/${pkg}/bookings`, a.token, {
      customerId: x, pilgrims: [{ customerId: x, roomType: 'quad' }], paidAmount: 150000,
    })).json;
    const entry = (await api.get('/finance', a.token)).json.items.find((t: { ref: string }) => t.ref === bk.reference);
    // Written by the booking: the finance page cannot edit or void it.
    expect((await api.patch(`/finance/${entry.id}`, a.token, { notes: 'x' })).status).toBe(409);
    expect((await api.post(`/finance/${entry.id}/void`, a.token, { reason: 'خطأ' })).status).toBe(409);

    const pilgrimId = (await api.get(`/umrah/${pkg}`, a.token)).json.pilgrims[0].id;
    expect((await api.post(`/umrah/bookings/${bk.id}/withdraw`, a.token, { pilgrimIds: [pilgrimId], refundAmount: 150000 })).status).toBe(200);
    expect((await api.del(`/umrah/${pkg}`, a.token)).status).toBe(409);

    const rows = await ledgerFor(api, bk.reference, a.user.agencyId);
    expect(rows).toHaveLength(2);
    expect(netOf(rows)).toBe(0);
    expect(rows.every((r) => r.source === 'umrah' && r.umrahBookingId === bk.id)).toBe(true);
  });
});
