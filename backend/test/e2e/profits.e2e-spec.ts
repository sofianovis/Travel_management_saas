/**
 * The profit report (phase 1, piece 4). Sales and costs of the bookings made
 * in a period, confirmed or cancelled; a cancelled booking counts the fee
 * kept against what the supplier kept. Then the period's result: other
 * income in, the agency's expenses out, supplier payments shown but not
 * taken (their cost is already in the bookings).
 */
import { Api, Session, businessToday as today, startApi } from './support/api.js';

let api: Api;
let admin: Session;
let employee: Session;
let manager: Session;
let b1: string;
let b2: string;
const refs: Record<string, string> = {};

/** A booking made now; `as` decides who sells it. */
const booking = async (name: string, body: object, as: Session = admin) => {
  const res = await api.post('/bookings', as.token, { customerName: name, paymentMethod: 'Cash', ...body });
  expect(res.status, JSON.stringify(res.json)).toBe(201);
  refs[name] = res.json.reference;
  return res.json as { id: string; reference: string };
};
const cancel = (id: string, body: object, as: Session = admin) => api.post(`/bookings/${id}/cancel`, as.token, { refundAmount: 0, ...body });
const entry = (type: string, category: string, amount: number) =>
  api.post('/finance', admin.token, { type, category, amount, method: 'Bank Transfer', date: today(), notes: category });
const profits = (as: Session, query: Record<string, string> = {}) =>
  api.get(`/finance/profits?${new URLSearchParams({ from: today(), to: today(), ...query })}`, as.token);

beforeAll(async () => {
  api = await startApi();
  admin = await api.registerAgency('profits');
  b1 = admin.user.branchId!;
  b2 = await api.addBranch(admin);
  employee = await api.addStaff(admin, 'employee', b1);
  manager = await api.addStaff(admin, 'branch_manager', b2);

  // General bookings.
  await booking('تذكرة', { type: 'flight', status: 'confirmed', amount: 60000, cost: 50000 });
  await booking('فندق بلا تكلفة', { type: 'hotel', status: 'confirmed', amount: 20000 }, employee);
  await booking('ينتظر', { type: 'flight', status: 'pending', amount: 15000, cost: 12000 });
  await booking('تأشيرة', { type: 'visa', status: 'confirmed', amount: 8000, cost: 6000 }, manager);

  // Umrah: a programme with its costs (180 000 a pilgrim), one without.
  const customer = async (name: string) => (await api.post('/customers', admin.token, { name })).json.id as string;
  const [father, son, alone] = [await customer('الأب'), await customer('الابن'), await customer('وحده')];
  const rajab = (await api.post('/umrah', admin.token, { name: 'عمرة رجب', status: 'open', priceQuad: 250000, costFlight: 100000, costHotelQuad: 50000, costVisa: 30000 })).json.id;
  const free = (await api.post('/umrah', admin.token, { name: 'عمرة بلا تكاليف', status: 'open', priceQuad: 100000 })).json.id;
  const family = (await api.post(`/umrah/${rajab}/bookings`, admin.token, {
    customerId: father,
    pilgrims: [father, son].map((customerId) => ({ customerId, roomType: 'quad' })),
    paidAmount: 300000,
    paymentMethod: 'Cash',
  })).json;
  refs.family = family.reference;
  const sonId = (await api.get(`/umrah/${rajab}`, admin.token)).json.pilgrims.find((p: { customerId: string }) => p.customerId === son).id;
  // 300 000 paid for 250 000 left: 30 000 back, 20 000 kept as a fee.
  const withdrawn = await api.post(`/umrah/bookings/${family.id}/withdraw`, admin.token, { pilgrimIds: [sonId], refundAmount: 30000, method: 'Cash' });
  expect(withdrawn.json).toMatchObject({ cancellationFees: 20000 });
  refs.alone = (await api.post(`/umrah/${free}/bookings`, admin.token, { customerId: alone, pilgrims: [{ customerId: alone, roomType: 'quad' }] })).json.reference;

  // The agency's own money.
  for (const [type, category, amount] of [
    ['income', 'other_income', 5000],
    ['expense', 'salaries', 30000],
    ['expense', 'marketing', 4000],
    ['expense', 'refunds', 1000],
    ['expense', 'supplier_payments', 40000],
  ] as const) {
    const res = await entry(type, category, amount);
    expect(res.status, JSON.stringify(res.json)).toBe(201);
  }
});
afterAll(() => api?.stop());

describe('cancelling a booking says what it really cost', () => {
  it('what the supplier kept becomes the cost, and is in the activity log', async () => {
    const sold = await booking('ألغى', { type: 'flight', status: 'confirmed', amount: 40000, cost: 35000, paidAmount: 10000 });
    const res = await cancel(sold.id, { refundAmount: 6000, method: 'Cash', supplierKept: 3000 });
    expect(res.status, JSON.stringify(res.json)).toBe(200);
    expect(res.json).toMatchObject({ status: 'cancelled', paidAmount: 4000, cost: 3000 });
    await new Promise((done) => setTimeout(done, 200)); // the log is written without waiting
    const { rows } = await api.db.query(`SELECT details FROM "ActivityLog" WHERE "agencyId" = $1 AND action = 'إلغاء حجز' ORDER BY "createdAt" DESC LIMIT 1`, [
      admin.user.agencyId,
    ]);
    expect(rows[0].details).toContain('احتفظ المورد بـ 3000');
  });

  it('left out: a booking still pending costs nothing, a confirmed one keeps its cost', async () => {
    const pending = await booking('لم يؤكد', { type: 'flight', status: 'pending', amount: 9000, cost: 7000 });
    expect((await cancel(pending.id, {})).json).toMatchObject({ cost: 0 });
    const confirmed = await booking('أكد ثم ألغى', { type: 'hotel', status: 'confirmed', amount: 30000, cost: 25000 });
    expect((await cancel(confirmed.id, {})).json).toMatchObject({ cost: 25000 });
  });

  it('only those who see costs may say it', async () => {
    const blind = await api.addStaff(admin, 'employee', b1);
    expect((await api.patch(`/settings/users/${blind.user.id}`, admin.token, { rights: [] })).status).toBe(200);
    const sold = await booking('بلا صلاحية', { type: 'transport', status: 'pending', amount: 1000 }, blind);
    expect((await cancel(sold.id, { supplierKept: 0 }, blind)).status).toBe(403);
    expect((await cancel(sold.id, {}, blind)).status).toBe(200);
    expect((await api.post('/bookings/' + sold.id + '/cancel', admin.token, { refundAmount: 0, supplierKept: -1 })).status).toBe(400);
  });
});

describe('the profit report', () => {
  it('adds up the bookings made in the period, by service', async () => {
    const res = await profits(admin);
    expect(res.status, JSON.stringify(res.json)).toBe(200);
    const { lines, total } = res.json;
    // Umrah: 250 000 + the 20 000 fee against one pilgrim's 180 000; the programme without costs sells 100 000.
    // Flight: 60 000, the 4 000 fee kept against the 3 000 the supplier kept, and nothing for the pending one cancelled.
    // Hotel: 20 000 without a cost, and a confirmed booking cancelled with nothing paid: 25 000 lost.
    // Transport: one cancelled with nothing paid or kept.
    expect(lines.map((l: { key: string }) => l.key)).toEqual(['umrah', 'flight', 'hotel', 'visa', 'transport']);
    expect(lines[0]).toMatchObject({ bookings: 2, sales: 370000, costs: 180000, profit: 190000, withoutCost: 1, label: null });
    expect(lines[1]).toMatchObject({ bookings: 3, sales: 64000, costs: 53000, profit: 11000, withoutCost: 0 });
    expect(lines[2]).toMatchObject({ bookings: 2, sales: 20000, costs: 25000, profit: -5000, withoutCost: 1 });
    expect(lines[3]).toMatchObject({ bookings: 1, sales: 8000, costs: 6000, profit: 2000 });
    expect(lines[4]).toMatchObject({ bookings: 1, sales: 0, costs: 0, profit: 0 });
    expect(total).toMatchObject({ key: null, bookings: 9, sales: 462000, costs: 264000, profit: 198000, withoutCost: 2 });
    expect(res.json.pending).toEqual({ count: 1, amount: 15000 });
  });

  it('names the bookings without a cost, so they can be completed', async () => {
    const { withoutCost } = (await profits(admin)).json;
    expect(withoutCost.count).toBe(2);
    expect(withoutCost.bookings).toEqual([
      expect.objectContaining({ kind: 'umrah', reference: refs.alone, customerName: 'وحده', service: 'umrah', sales: 100000 }),
      expect.objectContaining({ kind: 'booking', reference: refs['فندق بلا تكلفة'], service: 'hotel', sales: 20000, packageId: null }),
    ]);
  });

  it('the result: other income in, expenses out, supplier payments shown but not taken', async () => {
    const report = (await profits(admin)).json;
    expect(report.otherIncome).toEqual({ amount: 5000, categories: [{ category: 'other_income', amount: 5000, count: 1 }] });
    expect(report.expenses.amount).toBe(35000);
    expect(report.expenses.categories.map((c: { category: string }) => c.category).sort()).toEqual(['marketing', 'refunds', 'salaries']);
    expect(report.supplierPayments).toEqual({ amount: 40000, count: 1 });
    // A booking's own payments and refunds are already in its sales.
    expect(report.result).toBe(198000 + 5000 - 35000);
  });

  it('every grouping adds up to the same total, with names', async () => {
    const byPackage = (await profits(admin, { groupBy: 'package' })).json;
    expect(byPackage.lines.map((l: { label: string | null }) => l.label)).toEqual(['عمرة رجب', 'عمرة بلا تكاليف', null]);
    expect(byPackage.lines[2]).toMatchObject({ key: null, sales: 92000 });

    const byEmployee = (await profits(admin, { groupBy: 'employee' })).json;
    const seller = byEmployee.lines.find((l: { key: string }) => l.key === employee.user.id);
    expect(seller).toMatchObject({ label: 'موظف', bookings: 1, sales: 20000, withoutCost: 1 });

    const byBranch = (await profits(admin, { groupBy: 'branch' })).json;
    expect(byBranch.lines.find((l: { key: string }) => l.key === b2)).toMatchObject({ label: 'فرع ثان', sales: 8000 });
    for (const report of [byPackage, byEmployee, byBranch]) expect(report.total.profit).toBe(198000);
  });

  it('a branch manager sees their branch; employees need the right', async () => {
    const own = (await profits(manager)).json;
    expect(own.total).toMatchObject({ bookings: 1, sales: 8000 });
    expect(own.lines.map((l: { key: string }) => l.key)).toEqual(['visa']);
    // Not narrowed to their own entries: the branch's expenses are its result.
    expect((await profits(manager, { branchId: b1 })).json.total.sales).toBe(8000);
    expect((await profits(admin, { branchId: b2 })).json.total.sales).toBe(8000);
    const refused = await profits(employee);
    expect(refused.status).toBe(403);
  });

  it('counts the bookings made in the period only, and refuses a period upside down', async () => {
    const yesterday = new Date(Date.parse(`${today()}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
    const before = (await profits(admin, { from: yesterday, to: yesterday })).json;
    expect(before.total).toMatchObject({ bookings: 0, sales: 0 });
    expect(before.result).toBe(0);
    expect((await profits(admin, { from: today(), to: yesterday })).status).toBe(400);
    expect((await profits(admin, { groupBy: 'customer' })).status).toBe(400);
  });

  it('costs are not hidden from those who may see profits', async () => {
    const person = await api.addStaff(admin, 'employee', b1);
    expect((await api.patch(`/settings/users/${person.user.id}`, admin.token, { rights: ['profit.view'] })).status).toBe(200);
    const report = (await profits(person)).json;
    expect(report.total.costs).toBe(264000 - 6000);
  });
});
