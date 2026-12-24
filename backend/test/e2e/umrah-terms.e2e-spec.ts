/**
 * Payment terms and cancellation steps of an Umrah programme (phase 2, piece
 * 2, step C): the agency's defaults, the terms a booking keeps, the deposit,
 * what a withdrawal gives back or adds to the bill, and who may decide
 * otherwise.
 */
import { Api, Session, businessToday, ledgerFor, netOf, startApi } from './support/api.js';

let api: Api;
let admin: Session;
let manager: Session;
let employee: Session;

const percent = (value: number) => ({ unit: 'percent', value });
const amount = (value: number) => ({ unit: 'amount', value });
/** 10 % from the booking, 50 % with fewer than 15 days left. */
const STEPS = [{ days: null, ...percent(10) }, { days: 15, ...percent(50) }];

/** The day this many days from today, in Algeria. */
const inDays = (days: number) => new Date(Date.parse(`${businessToday()}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

const newPackage = async (over: object = {}) => {
  const res = await api.post('/umrah', admin.token, {
    name: 'عمرة الشروط', status: 'open', departure: inDays(10), returnDate: inDays(24), capacity: 50, priceQuad: 200000, ...over,
  });
  expect(res.status, JSON.stringify(res.json)).toBe(201);
  return res.json.id as string;
};
const newCustomer = async () => (await api.post('/customers', admin.token, { name: 'معتمر' })).json.id as string;
/** A booking for so many people, the first one paying. */
const book = async (pkg: string, people: number, paidAmount: number, who: Session = admin, paymentMethod = 'Cash') => {
  const ids = await Promise.all(Array.from({ length: people }, newCustomer));
  return api.post(`/umrah/${pkg}/bookings`, who.token, {
    customerId: ids[0], pilgrims: ids.map((customerId) => ({ customerId, roomType: 'quad' })), paidAmount, paymentMethod,
  });
};
const detail = async (pkg: string) => (await api.get(`/umrah/${pkg}`, admin.token)).json;
const pilgrimsOf = async (pkg: string, bookingId: string): Promise<string[]> =>
  (await detail(pkg)).pilgrims.filter((p: { bookingId: string }) => p.bookingId === bookingId).map((p: { id: string }) => p.id);
/** The first `count` pilgrims of a booking withdraw. */
const withdraw = async (pkg: string, bookingId: string, count: number, body: object, who: Session = admin) =>
  api.post(`/umrah/bookings/${bookingId}/withdraw`, who.token, { pilgrimIds: (await pilgrimsOf(pkg, bookingId)).slice(0, count), ...body });
const settings = async (body: object) => {
  const res = await api.patch('/settings', admin.token, body);
  expect(res.status, JSON.stringify(res.json)).toBe(200);
  return res.json;
};

beforeAll(async () => {
  api = await startApi();
  admin = await api.registerAgency('umrah-terms');
  manager = await api.addStaff(admin, 'branch_manager', admin.user.branchId);
  employee = await api.addStaff(admin, 'employee', admin.user.branchId);
});
afterAll(() => api?.stop());

describe('the terms of a programme', () => {
  const terms = { deposit: amount(50000), balanceDays: 30, payments: 3, steps: STEPS };

  it('an agency has none at first, and its programmes neither', async () => {
    expect((await api.get('/settings', admin.token)).json).toMatchObject({ umrahTerms: null, cancellationBase: 'price', cancellationClaim: 'staying' });
    expect((await detail(await newPackage())).terms).toBeNull();
  });

  it("start with the agency's, unless given or removed; those of older programmes stay", async () => {
    const before = await newPackage();
    // Sent in any order, kept from the earliest step to the latest.
    expect((await settings({ umrahTerms: { ...terms, steps: [...STEPS].reverse() } })).umrahTerms).toEqual(terms);
    expect((await detail(await newPackage())).terms).toMatchObject(terms);
    expect((await detail(await newPackage({ terms: { steps: [] } }))).terms).toBeNull();
    expect((await detail(await newPackage({ terms: { balanceDays: 7 } }))).terms).toMatchObject({ deposit: null, balanceDays: 7, steps: [] });
    expect((await detail(before)).terms).toBeNull();
    await settings({ umrahTerms: null });
    expect((await detail(await newPackage())).terms).toBeNull();
  });

  it('are changed whole, removed with null, and written to the activity log', async () => {
    const pkg = await newPackage({ terms });
    await api.patch(`/umrah/${pkg}`, admin.token, { name: 'اسم آخر' });
    expect((await detail(pkg)).terms).toMatchObject(terms);
    expect((await api.patch(`/umrah/${pkg}`, admin.token, { terms: { deposit: percent(30) } })).status).toBe(200);
    expect((await detail(pkg)).terms).toMatchObject({ deposit: percent(30), balanceDays: null, steps: [] });
    await api.patch(`/umrah/${pkg}`, admin.token, { terms: null });
    expect((await detail(pkg)).terms).toBeNull();
    await new Promise((r) => setTimeout(r, 300)); // activity is written after the response
    const entries = (await api.get('/activity', admin.token)).json.items.filter((e: { action: string }) => e.action === 'تعديل شروط برنامج');
    expect(entries).toHaveLength(2);
    expect(entries.map((e: { details: string }) => e.details).join()).toContain('العربون 50000 د.ج');
  });

  it('are refused when they make no sense', async () => {
    const pkg = await newPackage();
    const bad = [
      { deposit: percent(101) }, { deposit: percent(0) }, { deposit: { unit: 'euro', value: 5 } }, { balanceDays: 400 }, { balanceDays: 1.5 }, { balanceDays: 30, payments: 0 }, { balanceDays: 30, payments: 13 },
      { steps: [{ days: 15, ...percent(10) }, { days: 15, ...percent(20) }] }, { steps: [{ days: 0, ...percent(10) }] }, { steps: 'x' }, [], 'x',
    ];
    for (const value of bad) expect((await api.patch(`/umrah/${pkg}`, admin.token, { terms: value })).status, JSON.stringify(value)).toBe(400);
    expect((await api.patch('/settings', admin.token, { cancellationBase: 'cost' })).status).toBe(400);
    // Emptied, a rule that must have a value stays as it was.
    expect((await api.patch('/settings', admin.token, { cancellationClaim: '' })).json).toMatchObject({ cancellationClaim: 'staying' });
    await expect(api.db.query('UPDATE "UmrahPackage" SET "terms" = \'[]\' WHERE "id" = $1', [pkg])).rejects.toThrow(/UmrahPackage_terms_check/);
  });

  it('belong to those who manage programmes', async () => {
    const pkg = await newPackage();
    expect((await api.patch(`/umrah/${pkg}`, employee.token, { terms })).status).toBe(403);
    expect((await api.patch(`/umrah/${pkg}`, manager.token, { terms })).status).toBe(200);
  });
});

describe('the deposit and the balance', () => {
  let pkg: string;
  beforeAll(async () => {
    pkg = await newPackage({ departure: inDays(60), returnDate: inDays(74), terms: { deposit: percent(30), balanceDays: 30, steps: [] } });
  });

  it('an employee must take the deposit; a manager may accept less', async () => {
    const refused = await book(pkg, 2, 119999, employee);
    expect(refused.status).toBe(403);
    expect(refused.json.message).toContain('120000');
    expect((await detail(pkg)).bookings).toEqual([]);
    expect((await book(pkg, 2, 120000, employee)).status).toBe(201);
    const less = await book(pkg, 2, 0, manager);
    expect(less.status).toBe(201);
    expect(less.json).toMatchObject({ deposit: 120000, paidAmount: 0, balanceDue: inDays(30) });
    await new Promise((r) => setTimeout(r, 300));
    const log = (await api.get('/activity', admin.token)).json.items.find((e: { details: string }) => e.details.includes(less.json.reference));
    expect(log.details).toContain('العربون غير كامل: 0 د.ج من 120000');
  });

  it('follows the travellers: one who leaves takes their share away', async () => {
    const booking = (await book(pkg, 2, 0)).json;
    expect((await withdraw(pkg, booking.id, 1, { refundAmount: 0 })).json).toMatchObject({ deposit: 60000, total: 200000 });
  });

  it('someone who books after the last day owes the balance at once', async () => {
    const soon = await newPackage({ terms: { balanceDays: 30 } }); // leaves in 10 days
    expect((await book(soon, 1, 0)).json.balanceDue).toBe(businessToday());
  });

  it('a booking keeps the terms it was made with', async () => {
    const booking = (await book(pkg, 1, 60000)).json;
    await api.patch(`/umrah/${pkg}`, admin.token, { terms: { deposit: percent(50), steps: STEPS } });
    await settings({ cancellationBase: 'paid' });
    const read = (await detail(pkg)).bookings.find((b: { id: string }) => b.id === booking.id);
    expect(read).toMatchObject({ deposit: 60000, balanceDue: inDays(30), withdrawal: null, terms: { base: 'price' } });
    expect((await book(pkg, 1, 100000)).json).toMatchObject({ deposit: 100000, balanceDue: null, terms: { base: 'paid' } });
    await settings({ cancellationBase: 'price' });
  });

  it('a booking made without terms follows those written afterwards', async () => {
    const late = await newPackage();
    await book(late, 1, 0);
    expect((await detail(late)).bookings[0]).toMatchObject({ terms: null, deposit: 0, withdrawal: null });
    await api.patch(`/umrah/${late}`, admin.token, { terms: { deposit: amount(50000), steps: STEPS } });
    expect((await detail(late)).bookings[0]).toMatchObject({ deposit: 50000, withdrawal: { step: { days: 15, ...percent(50) } } });
  });
});

describe('a withdrawal', () => {
  /** The departure is in 10 days: 50 % is kept. */
  const paidBooking = async (people: number, paid: number, over: object = {}) => {
    const pkg = await newPackage({ terms: { steps: STEPS }, ...over });
    const res = await book(pkg, people, paid);
    expect(res.status, JSON.stringify(res.json)).toBe(201);
    return { pkg, id: res.json.id as string, reference: res.json.reference as string };
  };

  it('says what is kept from each pilgrim today', async () => {
    const { pkg, id } = await paidBooking(2, 400000);
    const booking = (await detail(pkg)).bookings[0];
    const ids = await pilgrimsOf(pkg, id);
    expect(booking.withdrawal).toEqual({ step: { days: 15, ...percent(50) }, fees: { [ids[0]]: 100000, [ids[1]]: 100000 } });
    // Earlier, the first step applies; before any step, nothing is kept.
    await api.patch(`/umrah/${pkg}`, admin.token, { departure: inDays(15), returnDate: inDays(29) });
    expect((await detail(pkg)).bookings[0].withdrawal.fees[ids[0]]).toBe(20000);
  });

  it('gives back the rest, and keeps the fee', async () => {
    const { pkg, id, reference } = await paidBooking(2, 400000);
    const res = await withdraw(pkg, id, 1, { refundAmount: 100000 });
    expect(res.json).toMatchObject({ places: 1, cancellationFees: 100000, paidAmount: 300000, total: 300000, remaining: 0 });
    expect(netOf(await ledgerFor(api, reference, admin.user.agencyId))).toBe(300000);
  });

  it('adds to the bill what payments do not cover, while someone still travels', async () => {
    const { pkg, id } = await paidBooking(2, 250000); // 50 000 above the price of the one who stays
    const res = await withdraw(pkg, id, 1, { refundAmount: 0 });
    expect(res.json).toMatchObject({ places: 1, cancellationFees: 100000, paidAmount: 250000, total: 300000, remaining: 50000 });
  });

  it('claims nothing more once nobody is left', async () => {
    const { pkg, id } = await paidBooking(1, 40000);
    expect((await withdraw(pkg, id, 1, { refundAmount: 0, addedFee: 60000 })).status).toBe(400);
    expect((await withdraw(pkg, id, 1, { refundAmount: 0 })).json).toMatchObject({ places: 0, cancellationFees: 40000, total: 40000, remaining: 0 });
  });

  it("follows the agency's two rules", async () => {
    await settings({ cancellationClaim: 'always' });
    const always = await paidBooking(1, 40000);
    expect((await withdraw(always.pkg, always.id, 1, { refundAmount: 0 })).json).toMatchObject({ total: 100000, remaining: 60000 });

    await settings({ cancellationClaim: 'never' });
    const never = await paidBooking(2, 250000);
    expect((await withdraw(never.pkg, never.id, 1, { refundAmount: 0 })).json).toMatchObject({ cancellationFees: 50000, total: 250000, remaining: 0 });

    await settings({ cancellationClaim: 'staying', cancellationBase: 'paid' });
    const paid = await paidBooking(2, 100000);
    // Half of what was paid for them: 25 000 each.
    expect(Object.values((await detail(paid.pkg)).bookings[0].withdrawal.fees)).toEqual([25000, 25000]);
    await settings({ cancellationBase: 'price' });
  });

  it('is recorded by an employee without giving money back; the rest is for a manager', async () => {
    const { pkg, id } = await paidBooking(2, 250000);
    expect((await withdraw(pkg, id, 1, { refundAmount: 0, addedFee: 0 }, employee)).status).toBe(403);
    expect((await withdraw(pkg, id, 1, { refundAmount: 0, addedFee: 50000 }, employee)).json).toMatchObject({ remaining: 50000 });

    const full = await paidBooking(1, 200000);
    expect((await withdraw(full.pkg, full.id, 1, { refundAmount: 100000 }, employee)).status).toBe(403);
    expect((await withdraw(full.pkg, full.id, 1, { refundAmount: 0 }, employee)).json).toMatchObject({ cancellationFees: 200000, refundDue: 100000 });
    // The booking says so until the manager gives it back.
    const refund = await api.post(`/umrah/bookings/${full.id}/payments`, manager.token, { direction: 'refund', amount: 100000, method: 'Cash' });
    expect(refund.json).toMatchObject({ cancellationFees: 100000, refundDue: 0, paidAmount: 100000, remaining: 0 });
  });

  it('only a manager may decide that nothing goes back later', async () => {
    const { pkg, id } = await paidBooking(1, 200000);
    expect((await withdraw(pkg, id, 1, { refundAmount: 0, refundLater: 0 }, employee)).status).toBe(403);
    expect((await withdraw(pkg, id, 1, { refundAmount: 0, refundLater: 200001 }, manager)).status).toBe(400);
    expect((await withdraw(pkg, id, 1, { refundAmount: 0, refundLater: 0 }, manager)).json).toMatchObject({ cancellationFees: 200000, refundDue: 0 });
  });

  it('a cheque that bounces leaves nothing to give back, and the fee owed by those who stay', async () => {
    const pkg = await newPackage({ terms: { steps: [{ days: null, ...percent(50) }] } });
    const { id } = (await book(pkg, 2, 400000, admin, 'Cheque')).json;
    expect((await withdraw(pkg, id, 1, { refundAmount: 0 })).json).toMatchObject({ refundDue: 100000, total: 400000, remaining: 0 });
    const cheque = (await api.get('/finance?status=pending&method=Cheque', admin.token)).json.items.find((e: { umrahBookingId: string }) => e.umrahBookingId === id);
    expect((await api.post(`/finance/${cheque.id}/settle`, admin.token, { outcome: 'bounced' })).status).toBe(200);
    expect((await detail(pkg)).bookings[0]).toMatchObject({ cancellationFees: 100000, refundDue: 0, paidAmount: 0, total: 300000, remaining: 300000 });
  });

  it('a manager may decide otherwise, within the price of those who leave; the log says what the terms were', async () => {
    const { pkg, id, reference } = await paidBooking(2, 250000);
    const attempt = (body: object) => withdraw(pkg, id, 1, body, manager);
    expect((await attempt({ refundAmount: 10000, addedFee: 5000 })).status).toBe(400);
    expect((await attempt({ refundAmount: 0, addedFee: 150001 })).status).toBe(400); // 200 000 - 50 000 already paid
    expect((await attempt({ refundAmount: 50000 })).json).toMatchObject({ cancellationFees: 0, paidAmount: 200000, remaining: 0 });
    await new Promise((r) => setTimeout(r, 300));
    const log = (await api.get('/activity', admin.token)).json.items.find(
      (e: { action: string; details: string }) => e.action === 'انسحاب معتمر' && e.details.includes(reference),
    );
    expect(log.details).toContain('المسترجع: 50000 د.ج');
    expect(log.details).toContain('حسب الشروط يُسترجع: 0 د.ج');
    expect(log.details).toContain('حسب الشروط يُضاف: 50000 د.ج');
  });
});
