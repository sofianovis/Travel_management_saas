/** "Today" (interface audit, piece 4; docs/TODAY.md): reminders, who leaves, and passports that end. */
import { Api, Session, businessToday, eventually, startApi } from './support/api.js';

let api: Api;
let admin: Session;
let b1: string;
let b2: string;
let emp: Session; // employee, branch 1
let emp2: Session; // employee, branch 2

beforeAll(async () => {
  api = await startApi();
  admin = await api.registerAgency('today');
  b1 = admin.user.branchId!;
  b2 = await api.addBranch(admin);
  emp = await api.addStaff(admin, 'employee', b1);
  emp2 = await api.addStaff(admin, 'employee', b2);
}, 60_000);
afterAll(() => api?.stop());

const today = businessToday();
const inDays = (n: number) => new Date(Date.parse(today) + n * 86_400_000).toISOString().slice(0, 10);
const sent = async (path: string, who: Session, body: object) => {
  const res = await api.post(path, who.token, body);
  expect([200, 201], JSON.stringify(res.json)).toContain(res.status);
  return res.json;
};
const book = (over: object = {}, who = emp) =>
  sent('/bookings', who, { customerName: 'سمير حداد', phone: '0550112233', type: 'flight', amount: 10000, date: inDays(3), ...over });
const debtOf = async (id: string, who = admin) => (await api.get(`/finance/debts?bookingId=${id}`, who.token)).json[0];

describe('a payment reminder', () => {
  it('is on the debt with its day and author, the last one only', async () => {
    const b = await book();
    expect((await debtOf(b.id)).reminded).toBeNull();
    const first = await sent(`/finance/reminders/${b.id}`, emp, { channel: 'call' });
    expect(first).toMatchObject({ channel: 'call', by: { id: emp.user.id } });
    await sent(`/finance/reminders/${b.id}`, admin, { channel: 'whatsapp' });
    const { reminded } = await debtOf(b.id);
    expect(reminded).toMatchObject({ channel: 'whatsapp', by: { id: admin.user.id } });
    expect(Date.now() - Date.parse(reminded.at)).toBeLessThan(60_000);
    const { json } = await api.get('/finance/debts', emp.token);
    expect(json.find((d: { id: string }) => d.id === b.id).reminded).toEqual(reminded);
    await eventually(async () => {
      const log = (await api.get('/activity?pageSize=50', admin.token)).json.items;
      expect(log.filter((e: { action: string; details: string }) => e.action === 'تذكير بالدفع' && e.details.includes(b.reference))).toHaveLength(2);
    });
  });

  it('is recorded once when the same one is sent twice', async () => {
    const b = await book();
    const key = crypto.randomUUID();
    const send = async () => {
      const res = await fetch(`${api.base}/finance/reminders/${b.id}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${emp.token}`, 'Content-Type': 'application/json', 'Idempotency-Key': key },
        body: JSON.stringify({ channel: 'call' }),
      });
      return { status: res.status, at: ((await res.json()) as { at: string }).at };
    };
    const first = await send();
    expect(first.status).toBe(201);
    expect(await send()).toEqual(first);
  });

  it('works for Umrah and for another branch, not for another agency, nor another way', async () => {
    const id = (await sent('/customers', emp, { name: 'ليلى عمراني', phone: '0661998877' })).id;
    const pkg = await sent('/umrah', admin, { name: 'عمرة', status: 'open', departure: inDays(100), returnDate: inDays(114), capacity: 50, priceQuad: 150000 });
    const umrah = await sent(`/umrah/${pkg.id}/bookings`, emp, { customerId: id, pilgrims: [{ customerId: id, roomType: 'quad' }] });
    await sent(`/finance/reminders/${umrah.id}`, emp2, { channel: 'call' });
    expect((await debtOf(umrah.id)).reminded).toMatchObject({ channel: 'call', by: { id: emp2.user.id } });
    const other = await api.registerAgency('today-other');
    const b = await book();
    expect((await api.post(`/finance/reminders/${b.id}`, other.token, { channel: 'call' })).status).toBe(404);
    expect((await api.post(`/finance/reminders/${b.id}`, emp.token, { channel: 'letter' })).status).toBe(400);
    expect((await debtOf(b.id)).reminded).toBeNull();
  });

  it('does not stop a booking without money from being deleted', async () => {
    const b = await book();
    await sent(`/finance/reminders/${b.id}`, emp, { channel: 'call' });
    expect((await api.del(`/bookings/${b.id}`, admin.token)).status).toBeLessThan(300);
  });
});

describe('who leaves', () => {
  it('lists the next seven days, today included, with the passport and what is left', async () => {
    const file = await sent('/customers', emp, { name: 'كمال زروقي', phone: '0770001122', passport: '188800011', passportExpiry: inDays(60) });
    const leaves = (over: object, who = emp) => book({ customerName: 'كمال زروقي', customerId: file.id, ...over }, who);
    const last = await leaves({ date: inDays(7) });
    const now = await leaves({ date: today, paidAmount: 4000, paymentMethod: 'Cash' });
    const beyond = await leaves({ date: inDays(8) });
    const gone = await leaves({ date: inDays(-1) });
    const undated = await leaves({ date: null });
    const cancelled = await leaves({ date: inDays(1) });
    await sent(`/bookings/${cancelled.id}/cancel`, admin, { refundAmount: 0, paidAmount: 0 });
    const elsewhere = await leaves({ date: inDays(1) }, emp2);

    const listOf = async (who: Session, query = '') => (await api.get(`/bookings/departures${query}`, who.token)).json as Array<{ id: string; date: string }>;
    const list = await listOf(emp);
    const ids = list.map((b) => b.id);
    expect(ids.indexOf(now.id)).toBeLessThan(ids.indexOf(last.id));
    expect(ids).toEqual(expect.arrayContaining([now.id, last.id]));
    for (const { id } of [beyond, gone, undated, cancelled, elsewhere]) expect(ids).not.toContain(id);
    expect(list.find((b) => b.id === now.id)).toMatchObject({ date: today, remaining: 6000, passportExpiry: inDays(60), passportRenewing: false });
    expect(list.map((b) => b.date)).toEqual(list.map((b) => b.date).sort());
    expect((await listOf(emp2)).map((b) => b.id)).toEqual([elsewhere.id]);
    expect((await listOf(admin, `?branchId=${b2}`)).map((b) => b.id)).toEqual([elsewhere.id]);
  });
});

describe('passports that end', () => {
  it('are the ones counted, the first to end on top', async () => {
    const file = (name: string, passport: string, passportExpiry: string) => sent('/customers', emp, { name, passport, passportExpiry });
    const later = await file('بلال', '188800012', inDays(180));
    const sooner = await file('توفيق', '188800013', today);
    const over = await file('ثامر', '188800014', inDays(-1));
    const fine = await file('جمال', '188800015', inDays(181));
    const { items, total } = (await api.get('/customers?passport=ending&pageSize=100', emp.token)).json;
    const ids = items.map((c: { id: string }) => c.id);
    expect(ids[0]).toBe(sooner.id);
    expect(ids.at(-1)).toBe(later.id);
    expect(ids).not.toContain(over.id);
    expect(ids).not.toContain(fine.id);
    expect((await api.get('/customers/stats', emp.token)).json.passportsExpiring).toBe(total);
  });
});
