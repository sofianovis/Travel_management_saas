/**
 * The last day to pay a flight, hotel, visa or transport booking, and what is
 * late or comes next in the debts list, for these and for Umrah (phase 2,
 * piece 6, step B).
 */
import { dayFirst } from '../../src/common/dates.js';
import { Api, Session, businessToday, eventually, startApi } from './support/api.js';

let api: Api;
let admin: Session;
let manager: Session;
let employee: Session;

/** The day this many days from today, in Algeria. */
const inDays = (days: number) => new Date(Date.parse(`${businessToday()}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
const TRIP = inDays(60);

const book = (body: object = {}, who: Session = employee) =>
  api.post('/bookings', who.token, { customerName: 'زبون', type: 'flight', date: TRIP, amount: 50000, paidAmount: 20000, paymentMethod: 'Cash', ...body });
const booked = async (body: object = {}, who: Session = employee) => {
  const res = await book(body, who);
  expect(res.status, JSON.stringify(res.json)).toBe(201);
  return res.json as { id: string; reference: string };
};
const edit = (id: string, body: object, who: Session = employee) => api.patch(`/bookings/${id}`, who.token, body);
const debt = async (id: string, who: Session = admin) => (await api.get(`/finance/debts?bookingId=${id}`, who.token)).json[0];
const logOf = async (reference: string, action: string) =>
  (await api.get('/activity', admin.token)).json.items
    .filter((e: { action: string; details: string }) => e.action === action && e.details.includes(reference))
    .map((e: { details: string }) => e.details) as string[];

beforeAll(async () => {
  api = await startApi();
  admin = await api.registerAgency('pay-before');
  manager = await api.addStaff(admin, 'branch_manager', admin.user.branchId);
  employee = await api.addStaff(admin, 'employee', admin.user.branchId);
});
afterAll(() => api?.stop());

describe('the last day to pay', () => {
  it('is the day agreed, or else the travel date', async () => {
    const res = await book({ payBefore: inDays(10) });
    expect(res.json).toMatchObject({ payBefore: inDays(10), late: null, next: { dueOn: inDays(10), amount: 30000 } });
    expect((await edit(res.json.id, { payBefore: '' })).json).toMatchObject({ payBefore: null, next: { dueOn: TRIP, amount: 30000 } });
    // Without either, nothing can be late.
    expect((await book({ date: '' })).json).toMatchObject({ late: null, next: null });
  });

  it('is a day to come, up to the trip; later needs a manager', async () => {
    expect((await book({ payBefore: inDays(-1) })).status).toBe(400);
    expect((await book({ payBefore: '2027-02-31' })).status).toBe(400);
    expect((await book({ payBefore: TRIP })).status).toBe(201);
    const refused = await book({ payBefore: inDays(61) });
    expect(refused.status).toBe(403);
    expect(refused.json.message).toContain(dayFirst(TRIP));
    const { reference } = await booked({ payBefore: inDays(90) }, manager);
    await eventually(async () => expect((await logOf(reference, 'حجز جديد'))[0]).toContain(`أجل الدفع ${dayFirst(inDays(90))} بعد تاريخ السفر ${dayFirst(TRIP)}`));
  });

  it('can be changed, with a trace; what a manager accepted stays when something else changes', async () => {
    const { id, reference } = await booked();
    expect((await edit(id, { payBefore: inDays(20) })).status).toBe(200);
    expect((await edit(id, { payBefore: inDays(75) })).status).toBe(403);
    expect((await edit(id, { payBefore: inDays(75) }, manager)).status).toBe(200);
    // The form sends every field back.
    expect((await edit(id, { payBefore: inDays(75), date: TRIP, notes: 'ملاحظة' })).status).toBe(200);
    await eventually(async () => expect((await logOf(reference, 'تعديل آجال الدفع')).sort()).toEqual([
      `${reference} (زبون): آخر أجل للدفع ${dayFirst(inDays(20))} (كان ${dayFirst(TRIP)})`,
      `${reference} (زبون): آخر أجل للدفع ${dayFirst(inDays(75))} (كان ${dayFirst(inDays(20))})`,
    ].sort()));
  });

  it('is looked at again when the trip is brought forward', async () => {
    const { id } = await booked({ payBefore: inDays(40) });
    expect((await edit(id, { date: inDays(30) })).status).toBe(403);
    expect((await edit(id, { date: inDays(30), payBefore: inDays(30) })).status).toBe(200);
    expect((await edit(id, { date: inDays(25) }, manager)).json.next).toMatchObject({ dueOn: inDays(30) });
    // Once all is paid, the date no longer matters.
    const paid = await booked({ payBefore: inDays(40), paidAmount: 50000 });
    expect((await edit(paid.id, { date: inDays(30) })).status).toBe(200);
  });

  it('is late from the day after, until paid or cancelled', async () => {
    const { id } = await booked({ payBefore: inDays(5) });
    await api.db.query('UPDATE "GeneralBooking" SET "payBefore" = $2 WHERE "id" = $1', [id, inDays(-1)]);
    const late = { late: { amount: 30000, since: inDays(-1) }, next: null };
    expect((await api.get(`/bookings/${id}`, employee.token)).json).toMatchObject(late);
    // The total on top of the page says which part of it is late.
    const owed = async () => (await api.get('/bookings/stats', employee.token)).json as { outstanding: number; late: number };
    const before = await owed();
    expect(before.late).toBe(30000);
    expect(before.outstanding).toBeGreaterThan(30000);
    // A day already past can stay while something else changes.
    expect((await edit(id, { payBefore: inDays(-1), notes: 'وعد بالدفع' })).json).toMatchObject(late);
    expect((await api.post(`/bookings/${id}/payments`, employee.token, { direction: 'payment', amount: 30000, method: 'Cash' })).json).toMatchObject({ late: null, next: null });
    expect(await owed()).toEqual({ ...before, outstanding: before.outstanding - 30000, late: 0 });

    const other = await booked({ date: inDays(-3) });
    expect((await owed()).late).toBe(30000);
    expect((await api.get(`/bookings/${other.id}`, employee.token)).json).toMatchObject({ late: { amount: 30000, since: inDays(-3) } });
    expect((await api.post(`/bookings/${other.id}/cancel`, manager.token, { refundAmount: 0 })).json).toMatchObject({ late: null, next: null });
    expect((await owed()).late).toBe(0);
  });
});

describe('the debts list', () => {
  let agency: Session;
  const debts = async (query = '') => (await api.get(`/finance/debts${query}`, agency.token)).json as Array<{ id: string; reference: string }>;
  const customer = async () => (await api.post('/customers', agency.token, { name: 'معتمر' })).json.id as string;
  const umrah = async (over: object, booking: object = {}) => {
    const pkg = (await api.post('/umrah', agency.token, {
      name: 'عمرة', status: 'open', departure: inDays(100), returnDate: inDays(114), capacity: 50, priceQuad: 150000, ...over,
    })).json.id;
    const customerId = await customer();
    const res = await api.post(`/umrah/${pkg}/bookings`, agency.token, { customerId, pilgrims: [{ customerId, roomType: 'quad' }], ...booking });
    expect(res.status, JSON.stringify(res.json)).toBe(201);
    return { ...res.json, pkg };
  };

  beforeAll(async () => {
    agency = await api.registerAgency('pay-before-debts');
  });

  it('gives what is late and next for each kind of booking, the most urgent first', async () => {
    const noDate = await booked({ date: '', customerId: await customer() }, agency);
    const soon = await booked({ payBefore: inDays(3) }, agency);
    const late = await booked({ date: inDays(-2) }, agency);
    const instalments = await umrah(
      { terms: { deposit: { unit: 'percent', value: 30 }, balanceDays: 30, payments: 1, steps: [] } },
      { paidAmount: 45000, paymentMethod: 'Cash', instalments: [{ dueOn: inDays(5), amount: 50000 }, { dueOn: inDays(70), amount: 55000 }] },
    );
    // No balance date on the programme: the departure is the last day.
    const plain = await umrah({ terms: null, departure: inDays(20), returnDate: inDays(34) });

    const all = await debts();
    expect(all.map(({ id }) => id)).toEqual([late.id, soon.id, instalments.id, plain.id, noDate.id]);
    expect(all).toMatchObject([
      { late: { amount: 30000, since: inDays(-2) }, next: null, dates: [{ dueOn: inDays(-2), amount: 30000 }] },
      { late: null, next: { amount: 30000, dueOn: inDays(3) } },
      { late: null, next: { amount: 50000, dueOn: inDays(5) }, dates: [{ dueOn: inDays(5), amount: 50000 }, { dueOn: inDays(70), amount: 55000 }] },
      { late: null, next: { amount: 150000, dueOn: inDays(20) }, remaining: 150000 },
      { late: null, next: null, dates: [] },
    ]);
    // The programme's own page says the same, and still prints no schedule.
    expect((await api.get(`/umrah/${plain.pkg}`, agency.token)).json.bookings[0]).toMatchObject({ instalments: [], next: { dueOn: inDays(20) } });
    // Inner values are not sent.
    expect(Object.keys(all[0])).not.toContain('payBefore');
    expect(Object.keys(all[2])).not.toContain('terms');
  });

  it('finds one booking, of either kind, for a receipt', async () => {
    const [first, , umrahDebt] = await debts();
    expect((await debts(`?bookingId=${first.id}`)).map(({ id }) => id)).toEqual([first.id]);
    expect((await debts(`?bookingId=${umrahDebt.id}`)).map(({ id }) => id)).toEqual([umrahDebt.id]);
    expect((await api.get('/finance/debts?bookingId=abc', agency.token)).status).toBe(400);
    // Another agency's does not exist. Another branch's does: any branch may receive its money (decided 2026-12-27).
    expect(await debt(first.id, admin)).toBeUndefined();
    const branch = (await api.post('/settings/branches', agency.token, { name: 'فرع ثان' })).json.id;
    const elsewhere = await api.addStaff(agency, 'employee', branch);
    expect(await debt(first.id, elsewhere)).toEqual(first);
    expect((await api.get('/finance/debts', elsewhere.token)).json.map(({ id }: { id: string }) => id)).not.toContain(first.id);
  });
});
