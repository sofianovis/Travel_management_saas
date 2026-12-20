/**
 * The finance page's API (roadmap step 14): voucher numbers, cheques that
 * count once cleared, voiding instead of deleting, server-side search and
 * totals, debts of both kinds of booking, and the admins' cash report.
 */
import { Api, businessToday, ledgerFor, Session, startApi } from './support/api.js';

let api: Api;
let a: Session;
let employee: Session;
let customer: string;

const today = businessToday();

beforeAll(async () => {
  api = await startApi();
  a = await api.registerAgency('finance');
  employee = await api.addStaff(a, 'employee', a.user.branchId);
  customer = (await api.post('/customers', a.token, { name: 'كريم الزبون', phone: '0550000001' })).json.id;
});
afterAll(() => api?.stop());

const entry = (over: object = {}) => ({ type: 'income', category: 'other_income', amount: 1000, method: 'Cash', date: today, ...over });
const add = async (over: object = {}, token = a.token) => (await api.post('/finance', token, entry(over))).json;
const stats = async () => (await api.get('/finance/stats', a.token)).json;
const settle = (id: string, outcome: string, note?: string) => api.post(`/finance/${id}/settle`, a.token, { outcome, note });

describe('manual entries', () => {
  it('get a voucher number and the name of who recorded them', async () => {
    const first = await add({ amount: 100 }, employee.token);
    const second = await add({ amount: 200 });
    const year = today.slice(0, 4);
    expect([first.reference, second.reference]).toEqual([`F-${year}-0001`, `F-${year}-0002`]);
    expect(first.createdBy).toEqual({ id: employee.user.id, name: 'موظف' });
  });

  it('numbers stay unique when entries are saved at the same moment', async () => {
    const saved = await Promise.all(Array.from({ length: 6 }, () => add({ amount: 1 })));
    expect(new Set(saved.map((e) => e.reference)).size).toBe(6);
  });

  it('refuses a category of the other type, a future date, and waiting cash', async () => {
    expect((await api.post('/finance', a.token, entry({ category: 'salaries' }))).status).toBe(400);
    expect((await api.post('/finance', a.token, entry({ date: '2099-01-01' }))).status).toBe(400);
    expect((await api.post('/finance', a.token, entry({ status: 'pending' }))).status).toBe(400);
    const id = (await add()).id;
    expect((await api.patch(`/finance/${id}`, a.token, { category: 'refunds' })).status).toBe(400);
    expect((await api.patch(`/finance/${id}`, a.token, { category: 'visa_sales' })).json.category).toBe('visa_sales');
  });

  it('only admins void; a voided entry leaves the totals but not the list', async () => {
    const before = await stats();
    const wrong = await add({ amount: 5000 });
    expect((await stats()).income).toBe(before.income + 5000);
    expect((await api.post(`/finance/${wrong.id}/void`, employee.token, { reason: 'خطأ' })).status).toBe(403);

    const voided = await api.post(`/finance/${wrong.id}/void`, a.token, { reason: 'سُجلت مرتين' });
    expect(voided.json).toMatchObject({ status: 'voided', statusNote: 'سُجلت مرتين', statusChangedBy: { id: a.user.id } });
    expect(await stats()).toEqual(before);
    expect((await api.get(`/finance?search=${wrong.reference}`, a.token)).json.total).toBe(1);
    expect((await api.post(`/finance/${wrong.id}/void`, a.token, { reason: 'مرة ثانية' })).status).toBe(409);
    expect((await api.patch(`/finance/${wrong.id}`, a.token, { notes: 'x' })).status).toBe(409);
  });
});

describe('cheques', () => {
  it('count once cleared, and only once', async () => {
    const before = await stats();
    const cheque = await add({ method: 'Cheque', amount: 7000, status: 'confirmed', ref: 'CHQ-77' });
    expect(cheque).toMatchObject({ status: 'pending', countedOn: null });
    const waiting = await stats();
    expect(waiting.income).toBe(before.income);
    expect(waiting.pending).toEqual({ amount: before.pending.amount + 7000, count: before.pending.count + 1 });

    // Any staff member who sees the entry may say what the bank did: an employee sees only
    // their own entries until given the whole journal (phase 1, piece 3).
    expect((await api.post(`/finance/${cheque.id}/settle`, employee.token, { outcome: 'confirmed' })).status).toBe(404);
    await api.patch(`/settings/users/${employee.user.id}`, a.token, { rights: ['booking.cost', 'journal.all'] });
    const cleared = await api.post(`/finance/${cheque.id}/settle`, employee.token, { outcome: 'confirmed' });
    expect(cleared.json).toMatchObject({ status: 'confirmed', countedOn: today });
    const after = await stats();
    expect(after.income).toBe(before.income + 7000);
    expect(after.balances.bank).toBe(before.balances.bank + 7000);
    expect((await settle(cheque.id, 'bounced')).status).toBe(409);
  });

  it('a bounced one is owed again on its booking, and leaves no refund', async () => {
    const booking = (await api.post('/bookings', a.token, { customerName: 'كريم', customerId: customer, type: 'flight', amount: 10000, paidAmount: 2000, paymentMethod: 'Cash' })).json;
    const paid = await api.post(`/bookings/${booking.id}/payments`, a.token, { direction: 'payment', amount: 8000, method: 'Cheque', note: 'شيك رقم 15' });
    expect(paid.json).toMatchObject({ paidAmount: 10000, pendingAmount: 8000, paymentStatus: 'paid' });

    // That money has not arrived: it cannot be given back.
    const refund = (amount: number) => api.post(`/bookings/${booking.id}/payments`, a.token, { direction: 'refund', amount, method: 'Cash' });
    expect((await refund(2001)).status).toBe(409);
    expect((await api.post(`/bookings/${booking.id}/cancel`, a.token, { refundAmount: 10000 })).status).toBe(409);

    const item = (await api.get('/finance?status=pending&method=Cheque', a.token)).json.items[0];
    expect(item.notes).toMatch(/شيك رقم 15$/);
    expect((await settle(item.id, 'bounced', 'رصيد غير كافٍ')).json).toMatchObject({ status: 'bounced', countedOn: null, statusNote: 'رصيد غير كافٍ' });
    expect((await api.get(`/bookings/${booking.id}`, a.token)).json).toMatchObject({ paidAmount: 2000, pendingAmount: 0, paymentStatus: 'partial' });
    expect(await ledgerFor(api, booking.reference, a.user.agencyId)).toHaveLength(2);
    expect((await refund(2000)).json.paidAmount).toBe(0);
  });

  it('two answers at once: one wins, the booking loses the amount once', async () => {
    const booking = (await api.post('/bookings', a.token, { customerName: 'سباق', type: 'visa', amount: 500, paidAmount: 500, paymentMethod: 'Cheque' })).json;
    expect(booking.pendingAmount).toBe(500);
    const { id } = (await api.get(`/finance?search=${booking.reference}`, a.token)).json.items[0];
    const statuses = (await Promise.all([settle(id, 'bounced'), settle(id, 'bounced'), settle(id, 'bounced')])).map((r) => r.status);
    expect(statuses.sort()).toEqual([200, 409, 409]);
    expect((await api.get(`/bookings/${booking.id}`, a.token)).json.paidAmount).toBe(0);
  });

  it('works for Umrah bookings too', async () => {
    const pkg = (await api.post('/umrah', a.token, { name: 'برنامج شيك', status: 'open', priceQuad: 90000 })).json.id;
    const booking = (
      await api.post(`/umrah/${pkg}/bookings`, a.token, {
        customerId: customer,
        pilgrims: [{ customerId: customer, roomType: 'quad' }],
        paidAmount: 90000,
        paymentMethod: 'Cheque',
      })
    ).json;
    expect(booking).toMatchObject({ paymentStatus: 'paid', pendingAmount: 90000 });
    const pilgrim = (await api.get(`/umrah/${pkg}`, a.token)).json.pilgrims[0].id;
    expect((await api.post(`/umrah/bookings/${booking.id}/withdraw`, a.token, { pilgrimIds: [pilgrim], refundAmount: 1 })).status).toBe(409);

    const { id } = (await api.get(`/finance?search=${booking.reference}`, a.token)).json.items[0];
    expect((await settle(id, 'bounced')).status).toBe(200);
    expect((await api.get(`/umrah/${pkg}`, a.token)).json.bookings[0]).toMatchObject({ paidAmount: 0, remaining: 90000, pendingAmount: 0 });
  });
});

describe('lists and sums', () => {
  it('pages, filters, sorts and searches in the database', async () => {
    await add({ type: 'expense', category: 'supplier_payments', amount: 333, method: 'CIB', supplierName: 'Hotel Aziza', date: '2026-01-10' });
    const list = async (query: string) => (await api.get(`/finance?${query}`, a.token)).json;
    expect((await list('pageSize=2&page=2')).items).toHaveLength(2);
    expect((await list('search=aziza')).items).toMatchObject([{ amount: 333, reference: expect.stringMatching(/^F-/) }]);
    expect((await list('type=expense&category=supplier_payments&method=CIB&from=2026-01-10&to=2026-01-10')).total).toBe(1);
    expect((await list('to=2026-01-09')).total).toBe(0);
    expect((await list('from=&to=&search=')).total).toBeGreaterThan(5);
    const amounts = (await list('sort=amount&direction=asc&pageSize=100')).items.map((e: { amount: number }) => e.amount);
    expect(amounts).toEqual([...amounts].sort((x, y) => x - y));
    expect((await api.get('/finance?from=2026-02-31', a.token)).status).toBe(400);
    expect((await api.get('/finance?type=دخل', a.token)).status).toBe(400);
  });

  it('debts list both kinds of booking, whole or for one customer', async () => {
    const other = (await api.post('/bookings', a.token, { customerName: 'بلا ملف', type: 'hotel', amount: 300 })).json;
    const all = (await api.get('/finance/debts', a.token)).json;
    expect(all.map((d: { remaining: number }) => d.remaining)).toEqual(expect.arrayContaining([90000, 10000, 300]));
    expect(all[0]).toMatchObject({ kind: 'umrah', title: 'برنامج شيك', remaining: 90000, pendingAmount: 0 });
    expect(all.some((d: { id: string }) => d.id === other.id)).toBe(true);

    const mine = (await api.get(`/finance/debts?customerId=${customer}`, a.token)).json;
    expect(mine.map((d: { kind: string }) => d.kind)).toEqual(['umrah', 'booking']);
    // No number was typed on the booking, so the customer file's is given.
    expect(mine[1].phone).toBe('0550000001');
    await api.post(`/bookings/${other.id}/cancel`, a.token, { refundAmount: 0 });
    expect((await api.get('/finance/debts', a.token)).json).toHaveLength(all.length - 1);
  });

  it('the report adds up a period for admins only', async () => {
    const query = '/finance/report?from=2026-01-01&to=2026-01-31';
    expect((await api.get(query, employee.token)).status).toBe(403);
    await add({ amount: 1000.5, category: 'visa_sales', date: '2026-01-15' });
    await add({ amount: 999, category: 'visa_sales', method: 'Cheque', date: '2026-01-15' }); // not cleared
    const report = (await api.get(query, a.token)).json;
    expect(report).toMatchObject({ income: 1000.5, expense: 333, net: 667.5 });
    expect(report.categories).toEqual([
      { type: 'income', category: 'visa_sales', amount: 1000.5, count: 1 },
      { type: 'expense', category: 'supplier_payments', amount: 333, count: 1 },
    ]);
    expect(report.methods).toHaveLength(2);
    expect((await api.get('/finance/report?from=2026-02-01&to=2026-01-01', a.token)).status).toBe(400);
    expect((await api.get('/finance/report', a.token)).status).toBe(400);
  });

  it('the dashboard counts what customers paid, refunds off and other costs aside', async () => {
    const read = async () => (await api.get('/finance/overview?period=today', a.token)).json;
    const before = await read();
    await add({ amount: 800, customerId: customer });
    await add({ type: 'expense', category: 'refunds', amount: 300, customerId: customer });
    await add({ type: 'expense', category: 'salaries', amount: 5000 });
    const after = await read();
    expect(after.collected).toBe(before.collected + 500);
    expect(after.days).toHaveLength(7);
    expect(after.days[6]).toEqual({ date: today, collected: after.collected });
    expect(after.topCustomers[0]).toMatchObject({ id: customer, name: 'كريم الزبون', paid: 500 });
    expect(after.recent[0].category).toBe('salaries');
  });
});
