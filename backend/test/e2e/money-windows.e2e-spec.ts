/**
 * The money windows (interface audit, piece 1, step B; docs/MONEY_WINDOWS.md):
 * cancelling a payment recorded by mistake, tills, money received for another
 * branch's booking, money promised to a customer, and banned customers.
 */
import { Api, Session, eventually, startApi } from './support/api.js';

let api: Api;
let admin: Session;
let b1: string;
let b2: string;
let emp: Session; // employee, branch 1
let mate: Session; // employee, branch 1
let mgr: Session; // branch manager, branch 1
let emp2: Session; // employee, branch 2

const BLACKLIST = 'محظور (Blacklist)';

beforeAll(async () => {
  api = await startApi();
  admin = await api.registerAgency('money-windows');
  b1 = admin.user.branchId!;
  b2 = await api.addBranch(admin);
  emp = await api.addStaff(admin, 'employee', b1);
  mate = await api.addStaff(admin, 'employee', b1);
  mgr = await api.addStaff(admin, 'branch_manager', b1);
  emp2 = await api.addStaff(admin, 'employee', b2);
}, 60_000);
afterAll(() => api?.stop());

const book = async (who: Session, over: object = {}) =>
  (await api.post('/bookings', who.token, { customerName: 'عميل', type: 'flight', amount: 10000, ...over })).json;
const pay = (who: Session, id: string, amount: number, over: object = {}) =>
  api.post(`/bookings/${id}/payments`, who.token, { direction: 'payment', amount, method: 'Cash', ...over });
const paymentsOf = async (who: Session, id: string) => (await api.get(`/finance/payments/${id}`, who.token)).json;
const voidIt = (who: Session, id: string) => api.post(`/finance/${id}/void`, who.token, { reason: 'كُتب خطأً' });
const openTill = async (who: Session, startingCash = 0, branchId?: string) =>
  (await api.post('/shifts/open', who.token, { startingCash, branchId })).json;
const closeTill = async (who: Session, over: object = {}) => {
  const { id, expectedCash } = (await api.get('/shifts/current', who.token)).json;
  return api.patch(`/shifts/${id}/close`, who.token, { actualEndingCash: expectedCash, expectedCash, ...over });
};
const setRule = (cashWithoutTill: string) => api.patch('/settings', admin.token, { cashWithoutTill });
const logged = (action: string, words: string) =>
  eventually(async () => {
    const { items } = (await api.get('/activity?pageSize=50', admin.token)).json;
    const found = items.find((line: { action: string; details: string }) => line.action === action && line.details.includes(words));
    if (!found) throw new Error(`not in the activity log yet: ${action}, ${words}`);
    return found;
  });

describe('a payment recorded by mistake', () => {
  it('is cancelled by its author while their till is open, and is owed again', async () => {
    await openTill(emp);
    const b = await book(emp);
    expect((await pay(emp, b.id, 10000)).json).toMatchObject({ paidAmount: 10000, paymentStatus: 'paid' });
    const before = await paymentsOf(emp, b.id);
    expect(before).toMatchObject({ total: 10000, remaining: 0, paidAmount: 10000, everPaid: true });
    expect(before.entries).toMatchObject([{ amount: 10000, mayVoid: true, branch: { id: b1 } }]);
    // A colleague sees the line, but may not touch it.
    expect((await paymentsOf(mate, b.id)).entries).toMatchObject([{ mayVoid: false }]);
    expect((await voidIt(mate, before.entries[0].id)).status).toBe(403);

    expect((await api.post(`/finance/${before.entries[0].id}/void`, emp.token, {})).status).toBe(400);
    expect((await voidIt(emp, before.entries[0].id)).json).toMatchObject({ status: 'voided', statusNote: 'كُتب خطأً', mayVoid: false });
    expect(await paymentsOf(emp, b.id)).toMatchObject({ remaining: 10000, paidAmount: 0, everPaid: true, entries: [{ status: 'voided' }] });
    expect((await api.get(`/bookings/${b.id}`, emp.token)).json).toMatchObject({ paidAmount: 0, paymentStatus: 'unpaid', everPaid: true });
    expect((await voidIt(emp, before.entries[0].id)).status).toBe(409);
    expect((await api.get('/shifts/current', emp.token)).json.expectedCash).toBe(0);
    expect(await logged('إلغاء حركة مالية', b.reference)).toBeTruthy();

    // The price stays one the customer was told: lowering it is still a discount.
    expect((await api.patch(`/bookings/${b.id}`, emp.token, { amount: 9000 })).status).toBe(403);
  });

  it('once the till is closed, by a manager, and the closed till keeps what was signed', async () => {
    const b = await book(emp);
    await pay(emp, b.id, 5000);
    const { id: tillId } = (await api.get('/shifts/current', emp.token)).json;
    expect((await closeTill(emp, { actualEndingCash: 500, gapReason: 'كُتب 5000 بدل 500' })).json).toMatchObject({ expectedEndingCash: 5000, discrepancy: -4500 });
    const [line] = (await paymentsOf(emp, b.id)).entries;
    expect(line.mayVoid).toBe(false);
    expect((await voidIt(emp, line.id)).status).toBe(403);

    await openTill(mgr);
    expect((await voidIt(mgr, line.id)).status).toBe(200);
    const sheet = (await api.get(`/shifts/${tillId}`, emp.token)).json;
    expect(sheet).toMatchObject({ expectedEndingCash: 5000, expectedCash: 5000, actualEndingCash: 500, discrepancy: -4500, gapReason: 'كُتب 5000 بدل 500', cashIn: 5000 });
    expect(sheet.financeTransactions.find((e: { id: string }) => e.id === line.id)).toMatchObject({ status: 'voided', cancelledAfter: true });

    // The right amount was in the closed drawer: it must not be expected in the manager's.
    expect((await pay(mate, b.id, 500, { alreadyCounted: true })).status).toBe(403);
    expect((await pay(mgr, b.id, 500, { alreadyCounted: true })).json.paidAmount).toBe(500);
    expect((await api.get('/shifts/current', mgr.token)).json.expectedCash).toBe(0);
    await closeTill(mgr);
  });

  it('not when part of it was given back since; a refund itself is not cancelled', async () => {
    const b = await book(mgr, { paidAmount: 6000 });
    await api.post(`/bookings/${b.id}/payments`, mgr.token, { direction: 'refund', amount: 1000, method: 'CIB' });
    const [refund, payment] = (await paymentsOf(mgr, b.id)).entries;
    expect([refund.mayVoid, payment.mayVoid]).toEqual([false, true]);
    expect((await voidIt(mgr, payment.id)).status).toBe(409);
    expect((await voidIt(mgr, refund.id)).status).toBe(409);
    expect((await api.get(`/bookings/${b.id}`, mgr.token)).json.paidAmount).toBe(5000);
  });

  it('an Umrah payment too: a fee the agency always claims is still owed, and a missing deposit is logged', async () => {
    await api.patch('/settings', admin.token, { cancellationClaim: 'always' });
    const customerId = (await api.post('/customers', admin.token, { name: 'معتمر' })).json.id;
    const pkg = (await api.post('/umrah', admin.token, {
      name: 'برنامج الدفعات', status: 'open', priceQuad: 100000, departure: '2028-03-01',
      terms: { deposit: { value: 20000, unit: 'amount' }, steps: [{ days: null, value: 30, unit: 'percent' }] },
    })).json;
    const bk = (await api.post(`/umrah/${pkg.id}/bookings`, mgr.token, {
      customerId, pilgrims: [{ customerId, roomType: 'quad' }], paidAmount: 20000, paymentMethod: 'CIB',
    })).json;
    const [deposit] = (await paymentsOf(emp2, bk.id)).entries; // programmes are shared by the branches
    expect(deposit.mayVoid).toBe(false);
    expect((await voidIt(mgr, deposit.id)).status).toBe(200);
    expect(await logged('إلغاء حركة مالية', 'العربون غير كامل')).toBeTruthy();

    const [pilgrim] = (await api.get(`/umrah/${pkg.id}`, mgr.token)).json.pilgrims;
    await api.patch('/settings', admin.token, { cancellationClaim: 'always' });
    // Everyone withdraws, having paid nothing: 30 000 is claimed. A payment meant for someone else comes and goes.
    const left = await api.post(`/umrah/bookings/${bk.id}/withdraw`, mgr.token, { pilgrimIds: [pilgrim.id], refundAmount: 0 });
    expect(left.json).toMatchObject({ cancellationFees: 30000, remaining: 30000 });
    await api.post(`/umrah/bookings/${bk.id}/payments`, mgr.token, { direction: 'payment', amount: 10000, method: 'CIB' });
    const [wrong] = (await paymentsOf(mgr, bk.id)).entries;
    expect((await voidIt(mgr, wrong.id)).status).toBe(200);
    expect(await paymentsOf(mgr, bk.id)).toMatchObject({ total: 30000, remaining: 30000, paidAmount: 0 });
  });
});

describe('tills', () => {
  it('closing: a gap needs a reason, and the page must have seen the last entry', async () => {
    await openTill(emp, 1000);
    const seen = (await api.get('/shifts/current', emp.token)).json;
    await book(emp, { paidAmount: 2000, paymentMethod: 'Cash' });
    const close = (body: object) => api.patch(`/shifts/${seen.id}/close`, emp.token, body);
    expect((await close({ actualEndingCash: 1000, expectedCash: seen.expectedCash })).json).toMatchObject({ statusCode: 409, code: 'till_moved' });
    expect((await close({ actualEndingCash: 2900, expectedCash: 3000 })).status).toBe(400);
    expect((await close({ actualEndingCash: 3000, expectedCash: 3000, gapReason: 'كتبتها ثم وجدت المبلغ' })).json).toMatchObject({ discrepancy: 0, gapReason: null });
  });

  it("colleagues' tills are for managers", async () => {
    const mine = (await api.get('/shifts', emp.token)).json;
    expect(mine.total).toBeGreaterThan(0);
    expect((await api.get('/shifts', mate.token)).json.total).toBe(0);
    expect((await api.get(`/shifts/${mine.items[0].id}`, mate.token)).status).toBe(404);
    expect((await api.get(`/shifts?userId=${emp.user.id}`, mgr.token)).json.total).toBe(mine.total);
    expect((await api.get(`/shifts/${mine.items[0].id}`, mgr.token)).json.id).toBe(mine.items[0].id);
    expect((await api.get(`/shifts/${mine.items[0].id}`, emp2.token)).status).toBe(404);
  });

  it('cash without an open till: a warning, or refused when the agency chose so', async () => {
    expect((await api.get('/shifts/status', mate.token)).json).toEqual({ shift: null, rule: 'warn' });
    expect((await book(mate, { paidAmount: 100, paymentMethod: 'Cash' })).paidAmount).toBe(100);
    expect((await setRule('sometimes')).status).toBe(400);
    expect((await setRule('refuse')).json.cashWithoutTill).toBe('refuse');
    expect((await api.get('/shifts/status', mate.token)).json.rule).toBe('refuse');

    const refused = await api.post('/bookings', mate.token, { customerName: 'x', type: 'visa', amount: 10, paidAmount: 10, paymentMethod: 'Cash' });
    expect(refused.json).toMatchObject({ statusCode: 409, code: 'till_needed' });
    expect((await book(mate, { paidAmount: 100, paymentMethod: 'CIB' })).paidAmount).toBe(100);
    const manual = { type: 'income', category: 'other_income', amount: 5, method: 'Cash', date: '2026-12-13' };
    expect((await api.post('/finance', mate.token, manual)).status).toBe(409);
    const till = await openTill(mate);
    expect((await api.post('/finance', mate.token, manual)).json.shiftId).toBe(till.id);
    expect((await api.get('/shifts/status', mate.token)).json).toEqual({ shift: { id: till.id, branchId: b1 }, rule: 'refuse' });
    await closeTill(mate);
    await setRule('warn');
  });

  it("an admin's money goes in their open till, wherever it is", async () => {
    const till = await openTill(admin, 0, b2);
    const b = await book(emp);
    await pay(admin, b.id, 700);
    expect((await paymentsOf(admin, b.id)).entries).toMatchObject([{ shiftId: till.id, branch: { id: b2 }, booking: { branch: { id: b1 } } }]);
    expect((await api.get('/shifts/current', admin.token)).json.expectedCash).toBe(700);
    await closeTill(admin);
  });

  it('a payment and the closing of its till at the same moment always add up', async () => {
    const b = await book(emp);
    for (let i = 0; i < 4; i++) {
      const till = await openTill(emp);
      const [closed] = await Promise.all([
        api.patch(`/shifts/${till.id}/close`, emp.token, { actualEndingCash: 0, gapReason: 'سباق' }),
        ...Array.from({ length: 3 }, () => pay(emp, b.id, 10)),
      ]);
      expect(closed.status).toBe(200);
      const { rows } = await api.db.query('SELECT coalesce(sum(amount), 0)::float AS sum FROM "FinanceTransaction" WHERE "shiftId" = $1', [till.id]);
      expect(closed.json.expectedEndingCash).toBe(rows[0].sum);
    }
  });
});

describe('a payment recorded by mistake, after a withdrawal', () => {
  const price = 100000;
  const group = async (count: number, paidAmount: number) => {
    await api.patch('/settings', admin.token, { cancellationClaim: 'staying' });
    const pkg = (await api.post('/umrah', admin.token, { name: 'برنامج الخطأ', status: 'open', priceQuad: price })).json;
    const pilgrims = [];
    for (let i = 0; i < count; i++) {
      const customerId = (await api.post('/customers', admin.token, { name: `معتمر الخطأ ${i}` })).json.id;
      pilgrims.push({ customerId, roomType: 'quad' });
    }
    const booking = (await api.post(`/umrah/${pkg.id}/bookings`, mgr.token, { customerId: pilgrims[0].customerId, pilgrims, paidAmount, paymentMethod: 'CIB' })).json;
    const all = (await api.get(`/umrah/${pkg.id}`, mgr.token)).json.pilgrims as Array<{ id: string }>;
    const withdraw = (body: object) => api.post(`/umrah/bookings/${booking.id}/withdraw`, mgr.token, { pilgrimIds: [all.at(-1)!.id], ...body });
    const payMore = (amount: number) => api.post(`/umrah/bookings/${booking.id}/payments`, mgr.token, { direction: 'payment', amount, method: 'CIB' });
    return { booking, withdraw, payMore };
  };

  it('a refund promised only because of it is neither owed nor given back', async () => {
    const { booking, withdraw, payMore } = await group(2, price);
    await payMore(price); // typed twice
    expect((await withdraw({ refundAmount: 0, paidAmount: price })).status).toBe(409);
    expect((await withdraw({ refundAmount: 0, refundLater: price, paidAmount: 2 * price })).json).toMatchObject({ refundDue: price });
    const { entries } = await paymentsOf(mgr, booking.id);
    expect((await voidIt(mgr, entries[0].id)).status).toBe(200);
    expect(await paymentsOf(mgr, booking.id)).toMatchObject({ total: price, paidAmount: price, remaining: 0 });
  });

  it('a fee kept is owed again, so the right payment can take its place', async () => {
    const { booking, withdraw, payMore } = await group(1, 30000);
    expect((await withdraw({ refundAmount: 0, refundLater: 0 })).json).toMatchObject({ cancellationFees: 30000, remaining: 0 });
    const [wrong] = (await paymentsOf(mgr, booking.id)).entries;
    expect((await voidIt(mgr, wrong.id)).status).toBe(200);
    expect(await paymentsOf(mgr, booking.id)).toMatchObject({ total: 30000, remaining: 30000 });
    expect((await payMore(30000)).json).toMatchObject({ paidAmount: 30000, remaining: 0 });
  });
});

describe("another branch's booking", () => {
  it('may be paid here: the money is ours, and both branches are named', async () => {
    const customerId = (await api.post('/customers', emp.token, { name: 'زبون الفرعين' })).json.id;
    const b = await book(emp, { customerId });
    const debts = async (query: string) => (await api.get(`/finance/debts?${query}`, emp2.token)).json;
    expect(await debts(`customerId=${customerId}`)).toMatchObject([{ id: b.id, branch: { id: b1 }, remaining: 10000 }]);
    expect(await debts(`reference=${b.reference}`)).toMatchObject([{ id: b.id }]);
    // The list to follow stays the branch's own (and Umrah, which all branches share).
    expect((await debts('')).map((debt: { id: string }) => debt.id)).not.toContain(b.id);

    const paid = await pay(emp2, b.id, 4000);
    expect(paid.status).toBe(200);
    // Only the booking's summary: not its notes, its attachment or who made it.
    expect(paid.json).toMatchObject({ id: b.id, paidAmount: 4000 });
    expect(paid.json).not.toHaveProperty('createdBy');
    expect((await api.get('/finance', emp2.token)).json.items).toMatchObject([{ branch: { id: b2 }, booking: { branch: { id: b1 } }, amount: 4000 }]);
    expect(await logged('دفعة حجز', 'استُلمت في فرع')).toBeTruthy();

    // Its other payments are not theirs to read; their own is.
    await pay(emp, b.id, 1000);
    expect(await paymentsOf(emp2, b.id)).toMatchObject({ paidAmount: 5000, entries: [{ amount: 4000 }] });
    expect((await paymentsOf(emp, b.id)).entries).toHaveLength(2);
    // Giving back stays with the booking's branch.
    expect((await api.post(`/bookings/${b.id}/payments`, emp2.token, { direction: 'refund', amount: 1, method: 'Cash' })).status).toBe(404);
  });

  it('never one of another agency', async () => {
    const other = await api.registerAgency('money-windows-other');
    const b = await book(emp);
    expect((await pay(other, b.id, 1)).status).toBe(404);
    expect((await api.get(`/finance/payments/${b.id}`, other.token)).status).toBe(404);
    expect((await api.get(`/finance/debts?reference=${b.reference}`, other.token)).json).toEqual([]);
  });
});

describe('cancelling a booking', () => {
  const cancel = (who: Session, id: string, body: object) => api.post(`/bookings/${id}/cancel`, who.token, body);

  it('money promised stays written until a manager gives it back', async () => {
    const b = await book(emp, { paidAmount: 8000, paymentMethod: 'CIB', status: 'confirmed' });
    expect((await cancel(emp, b.id, { refundAmount: 0, refundLater: 8001 })).status).toBe(400);
    expect((await cancel(emp, b.id, { refundAmount: 0, refundLater: 6000 })).json).toMatchObject({ status: 'cancelled', paidAmount: 8000, refundDue: 6000 });
    expect((await api.get('/bookings?toGiveBack=yes', emp.token)).json.items).toMatchObject([{ id: b.id }]);
    const refund = (who: Session, amount: number) => api.post(`/bookings/${b.id}/payments`, who.token, { direction: 'refund', amount, method: 'CIB' });
    expect((await refund(emp, 1000)).status).toBe(403);
    expect((await refund(mgr, 1000)).json).toMatchObject({ paidAmount: 7000, refundDue: 5000 });
    expect((await refund(mgr, 5000)).json).toMatchObject({ paidAmount: 2000, refundDue: 0 });
    expect((await api.get('/bookings?toGiveBack=yes', emp.token)).json.total).toBe(0);
  });

  it('is refused when a payment came in since the page was read', async () => {
    const b = await book(emp);
    await pay(mgr, b.id, 3000, { method: 'CIB' });
    const stale = await cancel(emp, b.id, { refundAmount: 0, paidAmount: 0 });
    expect(stale.status).toBe(409);
    expect(stale.json.message).toContain('3000');
    expect((await cancel(emp, b.id, { refundAmount: 0, refundLater: 3000, paidAmount: 3000 })).json).toMatchObject({ status: 'cancelled', refundDue: 3000 });
  });

  it('reopened, the cost comes back and the promise is dropped, with a trace', async () => {
    const b = await book(emp, { cost: 7000, paidAmount: 3000, paymentMethod: 'CIB' });
    expect((await cancel(emp, b.id, { refundAmount: 0, refundLater: 3000 })).json).toMatchObject({ cost: 0, costBeforeCancel: 7000 });
    expect((await api.patch(`/bookings/${b.id}`, emp.token, { status: 'pending' })).json).toMatchObject({ cost: 7000, costBeforeCancel: null, refundDue: 0, status: 'pending' });
    expect(await logged('إعادة فتح حجز', '3000')).toBeTruthy();
  });

  it('cancelling is no way around the right to sell below cost', async () => {
    const b = await book(emp, { cost: 7000 });
    await cancel(emp, b.id, { refundAmount: 0 });
    expect((await api.patch(`/bookings/${b.id}`, emp.token, { amount: 5000 })).status).toBe(403);
    expect((await api.patch(`/bookings/${b.id}`, emp.token, { amount: 5000, status: 'pending' })).status).toBe(403);
    expect((await api.patch(`/bookings/${b.id}`, mgr.token, { amount: 5000, status: 'pending' })).json).toMatchObject({ amount: 5000, cost: 7000 });
  });

  it('the database refuses a promise on a running booking, or above what was paid', async () => {
    const b = await book(emp, { paidAmount: 100, paymentMethod: 'CIB' });
    const set = (sql: string) => api.db.query(`UPDATE "GeneralBooking" SET ${sql} WHERE id = $1`, [b.id]);
    await expect(set('"refundDue" = 50')).rejects.toThrow(/refundDue_check/);
    await cancel(emp, b.id, { refundAmount: 0 });
    await expect(set('"refundDue" = 101')).rejects.toThrow(/refundDue_check/);
  });
});

describe('a banned customer', () => {
  let banned: string;
  beforeAll(async () => {
    banned = (await api.post('/customers', emp.token, { name: 'محمد الممنوع', tags: [BLACKLIST] })).json.id;
  });
  const sell = (who: Session, over: object = {}) =>
    api.post('/bookings', who.token, { customerName: 'محمد الممنوع', customerId: banned, type: 'hotel', amount: 100, ...over });

  it('is refused to employees; a manager goes on by saying so', async () => {
    expect((await sell(emp, { acceptBanned: true })).status).toBe(403);
    const asked = await sell(mgr);
    expect(asked.json).toMatchObject({ statusCode: 409, code: 'customer_banned' });
    expect(asked.json.message).toContain('محمد الممنوع');
    const sold = await sell(mgr, { acceptBanned: true });
    expect(sold.json).toMatchObject({ customerBanned: true });
    expect(await logged('حجز جديد', 'القائمة السوداء')).toBeTruthy();

    // Reopening is booking again. A running booking is still edited and paid by everyone.
    expect((await api.patch(`/bookings/${sold.json.id}`, emp.token, { notes: 'x' })).status).toBe(200);
    expect((await pay(emp, sold.json.id, 10, { method: 'CIB' })).status).toBe(200);
    await api.post(`/bookings/${sold.json.id}/cancel`, mgr.token, { refundAmount: 0 });
    const reopen = (who: Session, over = {}) => api.patch(`/bookings/${sold.json.id}`, who.token, { status: 'pending', ...over });
    expect((await reopen(emp)).status).toBe(403);
    expect((await reopen(mgr)).json.code).toBe('customer_banned');
    expect((await reopen(mgr, { acceptBanned: true })).json.status).toBe('pending');
  });

  it('is not moved onto an existing booking, nor taken off the list, by an employee', async () => {
    const b = await book(emp);
    expect((await api.patch(`/bookings/${b.id}`, emp.token, { customerId: banned })).status).toBe(403);
    expect((await api.patch(`/customers/${banned}`, emp.token, { tags: [] })).status).toBe(403);
    expect((await api.patch(`/customers/${banned}`, emp.token, { tags: [BLACKLIST, 'VIP'] })).status).toBe(200);
    expect((await api.patch(`/customers/${banned}`, mgr.token, { tags: ['VIP'] })).status).toBe(200);
    expect(await logged('القائمة السوداء', 'أزيل')).toBeTruthy();
    expect((await sell(emp)).status).toBe(201);
  });
});
