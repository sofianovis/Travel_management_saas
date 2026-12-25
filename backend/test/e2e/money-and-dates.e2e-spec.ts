/**
 * Exact money, real dates and database value guards (roadmap step 8).
 * The API keeps its JSON contract: amounts are numbers, dates "YYYY-MM-DD".
 */
import { Api, Session, startApi } from './support/api.js';

let api: Api;
let a: Session;

beforeAll(async () => {
  api = await startApi();
  a = await api.registerAgency('money');
});
afterAll(() => api?.stop());

const income = (over: object) => ({ type: 'income', category: 'other_income', amount: 10, date: '2026-10-04', ...over });

describe('money', () => {
  it('stores centimes exactly and returns JSON numbers', async () => {
    const res = await api.post('/finance', a.token, income({ amount: '1500.50' }));
    expect(res.status).toBe(201);
    expect(res.json).toMatchObject({ amount: 1500.5, cost: 0, date: '2026-10-04' });
    const row = (await api.db.query('SELECT amount::text a, date::text d FROM "FinanceTransaction" WHERE id = $1', [res.json.id])).rows[0];
    expect(row).toEqual({ a: '1500.50', d: '2026-10-04' });
  });

  it('refuses more than 2 decimals and impossible dates', async () => {
    expect((await api.post('/finance', a.token, income({ amount: 10.005 }))).status).toBe(400);
    expect((await api.post('/finance', a.token, income({ date: '2026-02-31' }))).status).toBe(400);
  });

  it('closes a till exactly where floats would not (0.1 + 0.2)', async () => {
    const shift = (await api.post('/shifts/open', a.token, { startingCash: 0.1 })).json;
    await api.post('/finance', a.token, income({ amount: 0.2, method: 'Cash' }));
    const closed = await api.patch(`/shifts/${shift.id}/close`, a.token, { actualEndingCash: 0.3 });
    expect(closed.json).toMatchObject({ expectedEndingCash: 0.3, discrepancy: 0 });
  });

  it('allows one open shift per user even under a race', async () => {
    const two = await Promise.all([api.post('/shifts/open', a.token, { startingCash: 0 }), api.post('/shifts/open', a.token, { startingCash: 0 })]);
    expect(two.map((r) => r.status).sort()).toEqual([201, 409]);
  });
});

describe('dates and blanks', () => {
  it("returns dates as YYYY-MM-DD, stores '' as NULL and records the creator's branch", async () => {
    const cust = await api.post('/customers', a.token, { name: 'عميل تاريخ', dateOfBirth: '1990-01-31', passportExpiry: '', bloodType: '' });
    expect(cust.json).toMatchObject({ dateOfBirth: '1990-01-31', passportExpiry: null });
    const row = (await api.db.query('SELECT "branchId", "dateOfBirth"::text dob, "bloodType" FROM "Customer" WHERE id = $1', [cust.json.id])).rows[0];
    expect(row).toEqual({ branchId: a.user.branchId, dob: '1990-01-31', bloodType: null });
  });

  it('keeps Umrah dates, times and decimal prices', async () => {
    const pkg = await api.post('/umrah', a.token, { name: 'عمرة', departure: '2027-01-10', returnDate: '2027-01-25', departureTime: '09:30', returnTime: '', priceQuad: 185000.5 });
    expect(pkg.json).toMatchObject({ departure: '2027-01-10', departureTime: '09:30', returnTime: null });
    expect(pkg.json.priceQuad).toBe(185000.5);
    expect((await api.patch(`/umrah/${pkg.json.id}`, a.token, { departureTime: '9h30' })).status).toBe(400);
    expect((await api.patch(`/umrah/${pkg.json.id}`, a.token, { returnDate: '2027-01-01' })).status).toBe(400);
  });
});

/** A copy of an entry with one other value: existing entries cannot be changed (permanent-ledger.e2e-spec.ts). */
const newEntry = (type: string, source: string) =>
  `INSERT INTO "FinanceTransaction" (id, reference, "agencyId", date, "countedOn", category, amount, type, source)
   SELECT gen_random_uuid()::text, 'F-GUARD', "agencyId", date, date, category, amount, ${type}, ${source} FROM "FinanceTransaction" LIMIT 1`;

describe('database guards', () => {
  it.each([
    ['finance type', newEntry(`'مدخول'`, 'source')],
    ['finance source', newEntry('type', `'import'`)],
    ['booking status', `UPDATE "GeneralBooking" SET status = 'done'`],
    ['user role', `UPDATE "User" SET role = 'root'`],
    ['package time', `UPDATE "UmrahPackage" SET "departureTime" = '25:00'`],
  ])('refuse an invalid %s even outside the API', async (_label, sql) => {
    // Seed one row of each kind so the statement has something to hit.
    await api.post('/bookings', a.token, { customerName: 'x', type: 'flight', amount: 1 });
    await api.post('/umrah', a.token, { name: 'x', priceQuad: 1 });
    await expect(api.db.query(sql)).rejects.toMatchObject({ code: '23514' }); // check_violation
  });
});
