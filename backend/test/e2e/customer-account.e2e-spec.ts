/**
 * A customer's account (interface audit, piece 3, step A; docs/CUSTOMER_PAGE.md):
 * every booking of theirs with what is left to pay, whatever its kind and its
 * branch, and their payments for those who may read them. And who looks like
 * the same person, when a new file is typed.
 */
import { Api, Session, startApi } from './support/api.js';

let api: Api;
let admin: Session;
let b1: string;
let b2: string;
let emp: Session; // employee, branch 1
let mate: Session; // employee, branch 1
let emp2: Session; // employee, branch 2

beforeAll(async () => {
  api = await startApi();
  admin = await api.registerAgency('customer-account');
  b1 = admin.user.branchId!;
  b2 = await api.addBranch(admin);
  emp = await api.addStaff(admin, 'employee', b1);
  mate = await api.addStaff(admin, 'employee', b1);
  emp2 = await api.addStaff(admin, 'employee', b2);
}, 60_000);
afterAll(() => api?.stop());

const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const customer = async (over: object = {}) => (await api.post('/customers', emp.token, { name: 'فريد تومي', ...over })).json.id as string;
const account = async (who: Session, id: string) => (await api.get(`/finance/customers/${id}`, who.token)).json;
const book = async (who: Session, customerId: string, over: object = {}) => {
  const res = await api.post('/bookings', who.token, { customerId, customerName: 'فريد تومي', type: 'flight', amount: 10000, ...over });
  expect(res.status, JSON.stringify(res.json)).toBe(201);
  return res.json;
};
const pay = (who: Session, id: string, amount: number, direction = 'payment') =>
  api.post(`/bookings/${id}/payments`, who.token, { direction, amount, method: 'Cash' });

describe("a customer's account", () => {
  it('is empty for a new file, and unknown for another agency', async () => {
    const id = await customer();
    expect(await account(emp, id)).toEqual({
      bookings: [], total: 0, paid: 0, pending: 0, remaining: 0, refundDue: 0, late: null, next: null, entries: [], hidden: 0,
    });
    const other = await api.registerAgency('customer-account-other');
    expect((await api.get(`/finance/customers/${id}`, other.token)).status).toBe(404);
    expect((await api.get('/finance/customers/nobody', emp.token)).status).toBe(404);
    expect((await api.get(`/finance/customers/${id}`, null)).status).toBe(401);
  });

  it('adds up bookings of every kind: what is owed first, late on top', async () => {
    const id = await customer();
    const paid = await book(emp, id, { type: 'visa', amount: 5000, paidAmount: 5000 });
    const next = await book(emp, id, { type: 'hotel', amount: 57000.5, date: inDays(30) });
    const late = await book(emp, id, { amount: 10000, paidAmount: 4000, date: inDays(-3) });
    const pkg = (await api.post('/umrah', admin.token, {
      name: 'عمرة', status: 'open', departure: inDays(100), returnDate: inDays(114), capacity: 50, priceQuad: 150000,
    })).json.id;
    const umrah = await api.post(`/umrah/${pkg}/bookings`, emp.token, {
      customerId: id, pilgrims: [{ customerId: id, roomType: 'quad' }], paidAmount: 50000, paymentMethod: 'Cash',
    });
    expect(umrah.status, JSON.stringify(umrah.json)).toBe(201);

    const read = await account(emp, id);
    expect(read.bookings.map((b: { id: string }) => b.id)).toEqual([late.id, next.id, umrah.json.id, paid.id]);
    expect(read.bookings).toMatchObject([
      { kind: 'booking', bookingType: 'flight', total: 10000, remaining: 6000, status: 'pending', late: { since: inDays(-3) } },
      { kind: 'booking', bookingType: 'hotel', remaining: 57000.5, next: { dueOn: inDays(30) } },
      { kind: 'umrah', packageId: pkg, places: 1, remaining: 100000, status: null },
      { kind: 'booking', remaining: 0, late: null, next: null },
    ]);
    expect(read).toMatchObject({
      total: 222000.5, paid: 59000, remaining: 163000.5, refundDue: 0,
      late: { amount: 6000, since: inDays(-3) }, next: { amount: 57000.5, dueOn: inDays(30) },
    });
    // The same amounts as "still to collect", and the receipts of every payment.
    const debts = (await api.get(`/finance/debts?customerId=${id}`, emp.token)).json;
    expect(debts.map((d: { id: string }) => d.id)).toEqual([late.id, next.id, umrah.json.id]);
    expect(read.entries.map((e: { amount: number }) => e.amount).sort((x: number, y: number) => x - y)).toEqual([4000, 5000, 50000]);
    expect(read.entries[0]).toMatchObject({ createdBy: { id: emp.user.id }, branch: { id: b1 } });
  });

  it('adds up what is due on the same day', async () => {
    const id = await customer();
    await book(emp, id, { date: inDays(20) });
    await book(emp, id, { type: 'hotel', amount: 57000, date: inDays(20) });
    expect((await account(emp, id)).next).toEqual({ amount: 67000, dueOn: inDays(20) });
  });

  it('a booking moved to another customer takes its payments along', async () => {
    const [wrong, right] = [await customer(), await customer({ name: 'صاحب الحجز' })];
    const b = await book(emp, wrong, { paidAmount: 3000 });
    const moved = await api.patch(`/bookings/${b.id}`, emp.token, { customerId: right, customerName: 'صاحب الحجز' });
    expect(moved.status, JSON.stringify(moved.json)).toBe(200);
    expect(await account(emp, wrong)).toMatchObject({ paid: 0, bookings: [], entries: [], hidden: 0 });
    expect(await account(emp, right)).toMatchObject({ paid: 3000, entries: [{ amount: 3000 }] });
  });

  it('a cancelled booking owes nothing: its fee is what they paid, and a promise is said', async () => {
    const id = await customer();
    const b = await book(emp, id, { paidAmount: 8000 });
    const res = await api.post(`/bookings/${b.id}/cancel`, emp.token, { refundAmount: 0, refundLater: 5000, paidAmount: 8000 });
    expect(res.status, JSON.stringify(res.json)).toBe(200);
    expect(await account(emp, id)).toMatchObject({
      bookings: [{ status: 'cancelled', remaining: 0, refundDue: 5000 }], total: 3000, paid: 8000, remaining: 0, refundDue: 5000, late: null, next: null,
    });
  });

  it('every branch reads the balance; the payments of another branch are only counted', async () => {
    const id = await customer();
    const b = await book(emp, id, { paidAmount: 3000 });
    expect((await pay(emp2, b.id, 1000)).status).toBe(200);
    const manual = await api.post('/finance', mate.token, {
      type: 'income', category: 'other_income', amount: 700, method: 'Cash', date: inDays(0), status: 'confirmed', customerId: id,
    });
    expect(manual.status, JSON.stringify(manual.json)).toBe(201);

    // Their own branch's booking: all its lines. A colleague's manual entry is not theirs to read.
    const own = await account(emp, id);
    expect(own.entries.map((e: { amount: number }) => e.amount).sort()).toEqual([1000, 3000]);
    expect(own.hidden).toBe(1);
    // Another branch: the balance, and what they received themselves.
    const elsewhere = await account(emp2, id);
    expect(elsewhere).toMatchObject({ paid: 4000, remaining: 6000, bookings: [{ id: b.id, branch: { id: b1 } }], entries: [{ amount: 1000 }], hidden: 2 });
    expect((await account(admin, id)).entries).toHaveLength(3);
    // Nothing a branch should not read of another's booking: its cost and its notes.
    for (const field of ['cost', 'notes', 'payBefore', 'terms']) expect(elsewhere.bookings[0]).not.toHaveProperty(field);
  });
});

describe('GET /customers/match with a name', () => {
  const similar = async (typed: Record<string, string>) =>
    (await api.get(`/customers/match?${new URLSearchParams(typed)}`, emp.token)).json.similar;

  it('names who looks like the same person, unless a birth date or a phone says otherwise', async () => {
    const id = await customer({ name: 'أسماء بلعيد', nameLatin: 'BELAID Asma', phone: '0550 11 22 33', dateOfBirth: '1990-05-01', passport: 'SIM1' });
    expect(await similar({ name: 'اسماء بلعيد' })).toMatchObject([{ id, name: 'أسماء بلعيد', phone: '0550 11 22 33', dateOfBirth: '1990-05-01', passport: 'SIM1' }]);
    expect(await similar({ nameLatin: 'asma belaid', phone: '+213550112233' })).toMatchObject([{ id }]);
    expect(await similar({ name: 'أسماء بلعيد', phone: '0660 00 00 00' })).toEqual([]);
    expect(await similar({ name: 'أسماء بلعيد', dateOfBirth: '1991-05-01' })).toEqual([]);
    expect(await similar({ name: 'أسماء' })).toEqual([]);
    expect(await similar({ name: 'أسماء بلعيد', except: id })).toEqual([]);
    expect(await similar({ passport: 'SIM1' })).toEqual([]);
    // All of them, the latest first: the first may be another person.
    const second = await customer({ name: 'أسماء بلعيد' });
    expect((await similar({ name: 'أسماء بلعيد' })).map((c: { id: string }) => c.id)).toEqual([second, id]);
    // Already named as the holder of the number: said once.
    expect((await api.get('/customers/match?passport=SIM1&name=' + encodeURIComponent('أسماء بلعيد'), emp.token)).json).toMatchObject({ passport: { id }, similar: [{ id: second }] });
  });
});
