/** "The day" of each employee (interface audit, piece 4, step B; docs/TODAY.md). */
import { Api, Session, businessToday, startApi } from './support/api.js';

let api: Api;
let admin: Session;
let b2: string;
let emp: Session; // employee, branch 1
let emp2: Session; // employee, branch 2

const today = businessToday();
const inDays = (n: number) => new Date(Date.parse(today) + n * 86_400_000).toISOString().slice(0, 10);
const sent = async (path: string, who: Session, body: object, method: 'post' | 'patch' = 'post') => {
  const res = await api[method](path, who.token, body);
  expect([200, 201], `${path} ${JSON.stringify(res.json)}`).toContain(res.status);
  return res.json;
};
const book = (over: object, who = emp) =>
  sent('/bookings', who, { customerName: 'سمير حداد', type: 'flight', amount: 10000, date: inDays(3), status: 'confirmed', ...over });
const dayOf = async (who: Session, query = '') => (await api.get(`/finance/day${query}`, who.token)).json;
const lineOf = (day: { lines: Array<{ employee: { id: string } | null }> }, who: Session) => day.lines.find((l) => l.employee?.id === who.user.id) as any;

beforeAll(async () => {
  api = await startApi();
  admin = await api.registerAgency('day');
  b2 = await api.addBranch(admin);
  emp = await api.addStaff(admin, 'employee', admin.user.branchId!);
  emp2 = await api.addStaff(admin, 'employee', b2);
}, 60_000);
afterAll(() => api?.stop());

it('starts with an empty line for oneself, and none for a manager', async () => {
  expect((await dayOf(emp)).lines).toEqual([
    { employee: { id: emp.user.id, name: expect.any(String) }, bookings: 0, sales: 0, toConfirm: 0, collected: 0, waiting: 0, givenBack: 0, tills: [] },
  ]);
  expect((await dayOf(admin)).lines).toEqual([]);
});

it('counts sales, money in and out, cheques and the till of each person', async () => {
  const shift = await sent('/shifts/open', emp, { startingCash: 1000 });
  await book({ amount: 30000, paidAmount: 12000, paymentMethod: 'Cash' });
  await book({ amount: 7000, status: 'pending' });
  // Cancelled with a fee: 2,000 of the 5,000 paid is kept.
  const gone = await book({ amount: 9000, paidAmount: 5000, paymentMethod: 'Cash' });
  await sent(`/bookings/${gone.id}/cancel`, admin, { refundAmount: 3000, paidAmount: 5000 });
  const cheque = await book({ amount: 8000 });
  await sent(`/bookings/${cheque.id}/payments`, emp, { direction: 'payment', amount: 6000, method: 'Cheque' });
  const id = (await sent('/customers', emp, { name: 'ليلى عمراني' })).id;
  const pkg = await sent('/umrah', admin, { name: 'عمرة', status: 'open', departure: inDays(100), returnDate: inDays(114), capacity: 50, priceQuad: 150000 });
  await sent(`/umrah/${pkg.id}/bookings`, emp, { customerId: id, pilgrims: [{ customerId: id, roomType: 'quad' }] });
  await book({ amount: 4000, paidAmount: 4000, paymentMethod: 'CIB' }, emp2);

  let mine = lineOf(await dayOf(emp), emp);
  expect(mine).toMatchObject({ bookings: 3, sales: 30000 + 2000 + 8000 + 150000, toConfirm: 1, collected: 17000, waiting: 6000, givenBack: 0 });
  expect(mine.tills).toMatchObject([{ id: shift.id, closedAt: null, gap: null }]);

  // 1,000 to start with and 17,000 in: 500 is missing.
  await sent(`/shifts/${shift.id}/close`, emp, { actualEndingCash: 17500, gapReason: 'خطأ في الصرف' }, 'patch');
  mine = lineOf(await dayOf(emp), emp);
  expect(mine.tills).toMatchObject([{ id: shift.id, gap: -500, gapReason: 'خطأ في الصرف' }]);

  const all = await dayOf(admin);
  expect(lineOf(all, emp)).toEqual(mine);
  expect(lineOf(all, emp2)).toMatchObject({ bookings: 1, sales: 4000, collected: 4000 });
  expect(lineOf(all, admin)).toMatchObject({ bookings: 0, givenBack: 3000 });
  expect(all.total).toEqual({ bookings: 4, toConfirm: 1, sales: 194000, collected: 21000, waiting: 6000, givenBack: 3000, missing: 500, extra: 0 });
  // The same money as the card of the home page.
  expect((await api.get('/finance/overview?period=today', admin.token)).json.collected).toBe(all.total.collected - all.total.givenBack);
});

it('shows each person only what they may see', async () => {
  expect((await dayOf(emp2)).lines.map((l: { employee: { id: string } }) => l.employee.id)).toEqual([emp2.user.id]);
  // Asking for another branch changes nothing for staff.
  expect((await dayOf(emp2, `?branchId=${admin.user.branchId}`)).lines).toEqual((await dayOf(emp2)).lines);
  expect((await dayOf(admin, `?branchId=${b2}`)).lines.map((l: { employee: { id: string } }) => l.employee.id)).toEqual([emp2.user.id]);
  const manager = await api.addStaff(admin, 'branch_manager', b2);
  expect((await dayOf(manager)).lines.map((l: { employee: { id: string } }) => l.employee.id)).toEqual([emp2.user.id]);
  const other = await api.registerAgency('day-other');
  expect((await dayOf(other)).lines).toEqual([]);
});

it('keeps the till of someone moved to another branch in their own day', async () => {
  const mover = await api.addStaff(admin, 'employee', admin.user.branchId!);
  const shift = await sent('/shifts/open', mover, { startingCash: 100 });
  await sent(`/settings/users/${mover.user.id}`, admin, { branchId: b2 }, 'patch');
  expect(lineOf(await dayOf(mover), mover).tills).toMatchObject([{ id: shift.id, gap: null }]);
});

it('reads another day', async () => {
  const before = await dayOf(admin, `?date=${inDays(-1)}`);
  expect(before).toMatchObject({ date: inDays(-1), lines: [], total: { bookings: 0, sales: 0, collected: 0 } });
  expect((await api.get('/finance/day?date=2026-02-31', admin.token)).status).toBe(400);
});
