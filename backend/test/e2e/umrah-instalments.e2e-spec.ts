/**
 * The payment dates of an Umrah booking (phase 2, piece 6, step A): proposed
 * from the programme's terms, settled by payments oldest first, changed by
 * staff up to the balance date and by a manager after it.
 */
import { addMonths, dayFirst } from '../../src/common/dates.js';
import { Api, Session, businessToday, eventually, startApi } from './support/api.js';

let api: Api;
let admin: Session;
let manager: Session;
let employee: Session;

type Line = { dueOn: string; amount: number; paid: number };
/** The day this many days from today, in Algeria. */
const inDays = (days: number) => new Date(Date.parse(`${businessToday()}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
const TODAY = inDays(0);
/** The programme leaves in 100 days and asks for the balance 30 days before. */
const BALANCE = inDays(70);
const TERMS = { deposit: { unit: 'percent', value: 30 }, balanceDays: 30, payments: 3, steps: [] };

const newPackage = async (over: object = {}) => {
  const res = await api.post('/umrah', admin.token, {
    name: 'عمرة بالتقسيط', status: 'open', departure: inDays(100), returnDate: inDays(114), capacity: 50, priceQuad: 150000, terms: TERMS, ...over,
  });
  expect(res.status, JSON.stringify(res.json)).toBe(201);
  return res.json.id as string;
};
/** Two travellers at 150 000 each, the first one paying. */
const book = async (pkg: string, body: object = {}, who: Session = admin) => {
  const ids = await Promise.all([1, 2].map(async () => (await api.post('/customers', admin.token, { name: 'معتمر' })).json.id as string));
  return api.post(`/umrah/${pkg}/bookings`, who.token, {
    customerId: ids[0], pilgrims: ids.map((customerId) => ({ customerId, roomType: 'quad' })), paidAmount: 90000, paymentMethod: 'Cash', ...body,
  });
};
const booked = async (pkg: string, body: object = {}) => {
  const res = await book(pkg, body);
  expect(res.status, JSON.stringify(res.json)).toBe(201);
  return res.json as { id: string; reference: string; instalments: Line[] };
};
const plan = (id: string, instalments: unknown, who: Session = employee) => api.patch(`/umrah/bookings/${id}/instalments`, who.token, { instalments });
const pay = (id: string, amount: number, direction = 'payment', method = 'Cash') =>
  api.post(`/umrah/bookings/${id}/payments`, admin.token, { direction, amount, method });
const lines = ({ instalments }: { instalments: Line[] }) => instalments.map(({ dueOn, amount, paid }) => `${dueOn} ${paid}/${amount}`);
const read = async (pkg: string, id: string) => (await api.get(`/umrah/${pkg}`, admin.token)).json.bookings.find((b: { id: string }) => b.id === id);

let pkg: string;
beforeAll(async () => {
  api = await startApi();
  admin = await api.registerAgency('instalments');
  manager = await api.addStaff(admin, 'branch_manager', admin.user.branchId);
  employee = await api.addStaff(admin, 'employee', admin.user.branchId);
  pkg = await newPackage();
});
afterAll(() => api?.stop());

describe('when booking', () => {
  const FIRST = addMonths(BALANCE, -2);
  const SECOND = addMonths(BALANCE, -1);

  it("follows the programme's number of payments, one a month until the balance date", async () => {
    const booking = await booked(pkg);
    expect(lines(booking)).toEqual([`${TODAY} 90000/90000`, `${FIRST} 0/70000`, `${SECOND} 0/70000`, `${BALANCE} 0/70000`]);
    expect(booking).toMatchObject({ late: null, next: { dueOn: FIRST, amount: 70000 }, balanceDue: BALANCE });
  });

  it('counts more than the deposit as paid today, and asks today for what is missing from it', async () => {
    expect(lines(await booked(pkg, { paidAmount: 120000 }))).toEqual([`${TODAY} 120000/120000`, `${FIRST} 0/60000`, `${SECOND} 0/60000`, `${BALANCE} 0/60000`]);
    expect(await booked(pkg, { paidAmount: 50000 })).toMatchObject({ next: { dueOn: TODAY, amount: 40000 }, late: null });
  });

  it('has no plan when the programme gives no date, only the departure; and nothing to plan when all is paid', async () => {
    const without = await newPackage({ terms: { deposit: TERMS.deposit, steps: [] } });
    expect(await booked(without)).toMatchObject({ instalments: [], late: null, next: { dueOn: inDays(100), amount: 210000 } });
    expect(await booked(pkg, { paidAmount: 300000 })).toMatchObject({ remaining: 0, late: null, next: null });
  });

  it('takes the dates staff agreed with the customer', async () => {
    const own = [{ dueOn: inDays(20), amount: 110000 }, { dueOn: BALANCE, amount: 100000 }];
    const res = await book(pkg, { instalments: own }, employee);
    expect(res.status).toBe(201);
    expect(lines(res.json)).toEqual([`${TODAY} 90000/90000`, `${inDays(20)} 0/110000`, `${BALANCE} 0/100000`]);
    // Exactly what is left, on real days to come, up to the balance date for an employee.
    expect((await book(pkg, { instalments: [{ dueOn: BALANCE, amount: 209999 }] })).status).toBe(400);
    expect((await book(pkg, { instalments: [{ dueOn: inDays(-1), amount: 210000 }] })).status).toBe(400);
    expect((await book(pkg, { instalments: [{ dueOn: inDays(71), amount: 210000 }] }, employee)).status).toBe(403);
    const extended = await book(pkg, { instalments: [{ dueOn: inDays(71), amount: 210000 }] }, manager);
    expect(extended.status).toBe(201);
    await eventually(async () => {
      const log = (await api.get('/activity', admin.token)).json.items.find((e: { details: string }) => e.details.includes(extended.json.reference));
      expect(log.details).toContain(`أجل دفع بعد آخر أجل: ${dayFirst(inDays(71))} بدل ${dayFirst(BALANCE)}`);
    });
  });
});

describe('money', () => {
  it('settles the oldest instalment first; a refund or a bounced cheque opens it again', async () => {
    const { id } = await booked(pkg);
    const [, first, second] = (await read(pkg, id)).instalments as Line[];
    expect((await pay(id, 100000)).json).toMatchObject({ next: { dueOn: second.dueOn, amount: 40000 } });
    expect((await pay(id, 50000, 'refund')).json).toMatchObject({ next: { dueOn: first.dueOn, amount: 20000 } });
    expect((await pay(id, 160000, 'payment', 'Cheque')).json).toMatchObject({ remaining: 0, next: null });
    const cheque = (await api.get('/finance?status=pending&method=Cheque', admin.token)).json.items.find((e: { umrahBookingId: string }) => e.umrahBookingId === id);
    expect((await api.post(`/finance/${cheque.id}/settle`, admin.token, { outcome: 'bounced' })).status).toBe(200);
    expect(await read(pkg, id)).toMatchObject({ next: { dueOn: first.dueOn, amount: 20000 } });
  });

  it('a change of price goes to the last one; a withdrawal is taken from the end', async () => {
    const { id } = await booked(pkg);
    const [one, two] = (await api.get(`/umrah/${pkg}`, admin.token)).json.pilgrims.filter((p: { bookingId: string }) => p.bookingId === id);
    await api.patch(`/umrah/pilgrims/${one.id}`, admin.token, { price: 170000 });
    expect((await read(pkg, id)).instalments.map((l: Line) => l.amount)).toEqual([90000, 70000, 70000, 90000]);
    const left = await api.post(`/umrah/bookings/${id}/withdraw`, admin.token, { pilgrimIds: [two.id], refundAmount: 0 });
    expect(left.json.instalments.map((l: Line) => l.amount)).toEqual([90000, 70000, 10000]);
  });

  it('is late from the day after, with what comes next', async () => {
    const { id } = await booked(pkg);
    await api.db.query(`UPDATE "UmrahInstalment" SET "dueOn" = $2 WHERE "bookingId" = $1 AND "dueOn" = $3`, [id, inDays(-1), addMonths(BALANCE, -2)]);
    await api.db.query(`UPDATE "UmrahInstalment" SET "dueOn" = $2 WHERE "bookingId" = $1 AND "amount" = 90000`, [id, inDays(-30)]);
    expect(await read(pkg, id)).toMatchObject({ late: { amount: 70000, since: inDays(-1) }, next: { dueOn: addMonths(BALANCE, -1), amount: 70000 } });
    // A late day can stay while the others change.
    const kept = [{ dueOn: inDays(-1), amount: 70000 }, { dueOn: BALANCE, amount: 140000 }];
    expect((await plan(id, kept)).json).toMatchObject({ late: { amount: 70000 }, next: { dueOn: BALANCE, amount: 140000 } });
  });
});

describe('changing the dates', () => {
  it('everyone may, up to the balance date; a manager may go past it', async () => {
    const { id, reference } = await booked(pkg);
    const changed = await plan(id, [{ dueOn: inDays(30), amount: 150000 }, { dueOn: BALANCE, amount: 60000 }]);
    expect(changed.status, JSON.stringify(changed.json)).toBe(200);
    expect(lines(changed.json)).toEqual([`${TODAY} 90000/90000`, `${inDays(30)} 0/150000`, `${BALANCE} 0/60000`]);

    const later = [{ dueOn: inDays(30), amount: 150000 }, { dueOn: inDays(85), amount: 60000 }];
    const refused = await plan(id, later);
    expect(refused.status).toBe(403);
    expect(refused.json.message).toContain(dayFirst(BALANCE));
    expect((await plan(id, later, manager)).status).toBe(200);
    // Once accepted, an employee can change the other line and leave this one.
    expect((await plan(id, [{ dueOn: inDays(40), amount: 150000 }, later[1]])).status).toBe(200);

    await eventually(async () => {
      const entries = (await api.get('/activity', admin.token)).json.items.filter(
        (e: { action: string; details: string }) => e.action === 'تعديل آجال الدفع' && e.details.includes(reference),
      );
      expect(entries).toHaveLength(3);
      expect(entries[0].details).toContain(`من [150000 د.ج في ${dayFirst(inDays(30))}، 60000 د.ج في ${dayFirst(inDays(85))}] إلى [150000 د.ج في ${dayFirst(inDays(40))}، 60000 د.ج في ${dayFirst(inDays(85))}]`);
    });
  });

  it('plans what is left: money already paid keeps its line', async () => {
    const { id } = await booked(pkg);
    await pay(id, 30000);
    const first = addMonths(BALANCE, -2);
    expect((await plan(id, [{ dueOn: BALANCE, amount: 210000 }])).status).toBe(400);
    expect(lines((await plan(id, [{ dueOn: BALANCE, amount: 180000 }])).json)).toEqual([`${TODAY} 90000/90000`, `${first} 30000/30000`, `${BALANCE} 0/180000`]);
  });

  it('follows the balance date when the departure moves', async () => {
    const moving = await newPackage();
    const { id } = await booked(moving);
    await api.patch(`/umrah/${moving}`, admin.token, { departure: inDays(105) });
    expect((await read(moving, id)).instalments.at(-1)).toMatchObject({ dueOn: inDays(75), amount: 70000 });
    await api.patch(`/umrah/${moving}`, admin.token, { departure: inDays(50) });
    expect((await read(moving, id)).instalments.at(-1)).toMatchObject({ dueOn: inDays(20) });
  });

  it('dates a booking that had none, up to the departure', async () => {
    const without = await newPackage({ terms: null });
    const { id } = await booked(without);
    expect((await plan(id, [{ dueOn: inDays(101), amount: 210000 }])).status).toBe(403);
    expect((await plan(id, [{ dueOn: inDays(100), amount: 210000 }])).json).toMatchObject({ next: { dueOn: inDays(100), amount: 210000 } });
  });

  it('a booking made before this follows its terms', async () => {
    const { id } = await booked(pkg);
    await api.db.query('DELETE FROM "UmrahInstalment" WHERE "bookingId" = $1', [id]);
    expect(lines(await read(pkg, id))).toEqual([`${TODAY} 90000/90000`, `${BALANCE} 0/210000`]);
  });

  it('is refused when it makes no sense', async () => {
    const { id } = await booked(pkg);
    const day = { dueOn: BALANCE, amount: 105000 };
    for (const bad of [[], null, 'x', [day, day], [{ dueOn: '2027-02-31', amount: 210000 }], [{ dueOn: BALANCE, amount: 0 }], [{ amount: 210000 }], [null]]) {
      expect((await plan(id, bad, admin)).status, JSON.stringify(bad)).toBe(400);
    }
    await pay(id, 210000);
    expect((await plan(id, [{ dueOn: BALANCE, amount: 1 }])).status).toBe(409);
    await expect(api.db.query('UPDATE "UmrahInstalment" SET "amount" = 0 WHERE "bookingId" = $1', [id])).rejects.toThrow(/UmrahInstalment_amount_check/);
  });

  it("another agency's booking does not exist", async () => {
    const { id } = await booked(pkg);
    const other = await api.registerAgency('instalments-other');
    expect((await plan(id, [{ dueOn: BALANCE, amount: 210000 }], other)).status).toBe(404);
  });
});
