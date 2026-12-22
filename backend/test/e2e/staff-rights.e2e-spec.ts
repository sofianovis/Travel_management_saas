/**
 * Rights per staff member (phase 1, piece 3). Each role starts with default
 * rights; the admin may tick or untick any of them for one person, and set
 * the most they may give back in a day. The API checks every right on every
 * request, from the database: a change applies without signing in again.
 */
import { Api, Session, businessToday as today, startApi } from './support/api.js';

let api: Api;
let admin: Session;
let branchId: string;

beforeAll(async () => {
  api = await startApi();
  admin = await api.registerAgency('rights');
  branchId = admin.user.branchId!;
});
afterAll(() => api?.stop());

/** Changes a staff account's rights (and limit) as the admin does from the staff screen. */
const setRights = async (who: Session, body: { rights?: string[] | null; refundLimit?: number | string | null; role?: string }) => {
  const res = await api.patch(`/settings/users/${who.user.id}`, admin.token, body);
  expect(res.status, JSON.stringify(res.json)).toBe(200);
  return res.json;
};

/** An employee of the main branch with exactly these rights. */
const employeeWith = async (rights: string[], refundLimit: number | null = null) => {
  const person = await api.addStaff(admin, 'employee', branchId);
  await setRights(person, { rights, refundLimit });
  return person;
};

/** A booking with money paid on it, sold by `who`. */
const paidBooking = async (who: Session, paid: number, over: object = {}) => {
  const res = await api.post('/bookings', who.token, { customerName: 'عميل', type: 'flight', amount: 5000, paidAmount: paid, paymentMethod: 'Cash', ...over });
  expect(res.status, JSON.stringify(res.json)).toBe(201);
  return res.json as { id: string; reference: string };
};

const refund = (who: Session, bookingId: string, amount: number) =>
  api.post(`/bookings/${bookingId}/payments`, who.token, { direction: 'refund', amount, method: 'Cash' });

describe('choosing rights on the staff screen', () => {
  it('a new account follows its role; a chosen list is kept, in order, and marked as custom', async () => {
    const person = await api.addStaff(admin, 'employee', branchId);
    const listed = (await api.get('/settings/users', admin.token)).json.find((u: { id: string }) => u.id === person.user.id);
    expect(listed).toMatchObject({ rights: ['booking.cost'], customRights: false, refundLimit: null });

    const saved = await setRights(person, { rights: ['list.export', 'money.refund'], refundLimit: '2500.50' });
    expect(saved).toMatchObject({ rights: ['money.refund', 'list.export'], customRights: true, refundLimit: 2500.5 });
    expect((await api.get('/auth/me', person.token)).json).toMatchObject({ rights: ['money.refund', 'list.export'], refundLimit: 2500.5 });
  });

  it('the role’s own list is stored as "the role’s defaults"; a new role brings its defaults', async () => {
    const person = await employeeWith(['money.refund']);
    expect(await setRights(person, { rights: ['booking.cost'] })).toMatchObject({ customRights: false });
    await setRights(person, { rights: ['money.refund'] });
    const promoted = await setRights(person, { role: 'branch_manager' });
    expect(promoted.customRights).toBe(false);
    expect(promoted.rights).toContain('profit.view');
    expect(promoted.rights).not.toContain('record.delete');
    // null: back to the role's defaults.
    await setRights(person, { rights: [] });
    expect(await setRights(person, { rights: null })).toMatchObject({ customRights: false, rights: promoted.rights });
  });

  it('admins have every right and no limit, whatever is sent', async () => {
    const person = await employeeWith([], 1000);
    const made = await setRights(person, { role: 'admin', rights: ['list.export'], refundLimit: 50 });
    expect(made).toMatchObject({ customRights: false, refundLimit: null });
    expect(made.rights).toContain('record.delete');
  });

  it('refuses unknown rights and a negative limit; the database refuses them too', async () => {
    const person = await api.addStaff(admin, 'employee', branchId);
    const bad = (body: object) => api.patch(`/settings/users/${person.user.id}`, admin.token, body);
    expect((await bad({ rights: ['money.refund', 'all.powers'] })).status).toBe(400);
    expect((await bad({ rights: ['money.refund', 'money.refund'] })).status).toBe(400);
    expect((await bad({ refundLimit: -1 })).status).toBe(400);
    expect((await bad({ refundLimit: 10.555 })).status).toBe(400);
    await expect(api.db.query(`UPDATE "User" SET rights = ARRAY['all.powers'] WHERE id = $1`, [person.user.id])).rejects.toThrow(/User_rights_check/);
    await expect(api.db.query(`UPDATE "User" SET "refundLimit" = -5 WHERE id = $1`, [person.user.id])).rejects.toThrow(/User_refundLimit_check/);
  });

  it('only admins choose rights, and every change is in the activity log', async () => {
    const manager = await api.addStaff(admin, 'branch_manager', branchId);
    expect((await api.patch(`/settings/users/${manager.user.id}`, manager.token, { rights: ['record.delete'] })).status).toBe(403);
    await employeeWith(['money.refund', 'expense.record'], 3000);
    await new Promise((done) => setTimeout(done, 200)); // the log is written without waiting
    const { rows } = await api.db.query(`SELECT details FROM "ActivityLog" WHERE "agencyId" = $1 AND action = 'تعديل موظف' ORDER BY "createdAt" DESC LIMIT 1`, [
      admin.user.agencyId,
    ]);
    expect(rows[0].details).toContain('+ إرجاع الأموال');
    expect(rows[0].details).toContain('− رؤية تكلفة الحجز');
    expect(rows[0].details).toContain('3000');
  });
});

describe('a right is checked on every request, without signing in again', () => {
  it('giving and taking back the right to refund', async () => {
    const person = await employeeWith([]);
    const booking = await paidBooking(admin, 1000);
    const refused = await refund(person, booking.id, 100);
    expect(refused.status).toBe(403);
    expect(refused.json.message).toContain('إرجاع الأموال');

    await setRights(person, { rights: ['money.refund'] });
    expect((await api.get('/auth/me', person.token)).json.rights).toEqual(['money.refund']);
    expect((await refund(person, booking.id, 100)).status).toBe(200);

    await setRights(person, { rights: [] });
    expect((await refund(person, booking.id, 100)).status).toBe(403);
  });
});

describe('the daily refund limit', () => {
  it('counts every refund of the day, so a large one cannot be split', async () => {
    const person = await employeeWith(['money.refund', 'expense.record'], 1000);
    const booking = await paidBooking(admin, 3000);
    expect((await refund(person, booking.id, 600)).status).toBe(200);
    const over = await refund(person, booking.id, 500);
    expect(over.status).toBe(403);
    expect(over.json.message).toContain('1000');
    expect(over.json.message).toContain('400'); // what is left today
    expect((await refund(person, booking.id, 400)).status).toBe(200);
    expect((await refund(person, booking.id, 0.01)).status).toBe(403);
    // A manual "refunds" expense counts too.
    const manual = await api.post('/finance', person.token, { type: 'expense', category: 'refunds', amount: 1, method: 'Cash', date: today() });
    expect(manual.status).toBe(403);
    // The refused attempts left nothing in the journal or on the booking.
    expect((await api.get(`/bookings/${booking.id}`, admin.token)).json.paidAmount).toBe(2000);
  });

  it('two refunds at the same moment cannot both fit under the limit', async () => {
    const person = await employeeWith(['money.refund'], 1000);
    const booking = await paidBooking(admin, 3000);
    const results = await Promise.all([refund(person, booking.id, 600), refund(person, booking.id, 600), refund(person, booking.id, 600)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 403, 403]);
  });

  it('cancelling with a refund, and the admin, follow the same rules', async () => {
    const person = await employeeWith(['money.refund'], 500);
    const booking = await paidBooking(admin, 2000);
    expect((await api.post(`/bookings/${booking.id}/cancel`, person.token, { refundAmount: 800, method: 'Cash' })).status).toBe(403);
    // No limit for admins.
    expect((await api.post(`/bookings/${booking.id}/cancel`, admin.token, { refundAmount: 2000, method: 'Cash' })).status).toBe(200);
  });
});

describe('expenses, discounts and costs', () => {
  it('an expense needs its right; income does not', async () => {
    const person = await employeeWith([]);
    const entry = (type: string, category: string) => api.post('/finance', person.token, { type, category, amount: 100, method: 'Cash', date: today() });
    expect((await entry('expense', 'supplier_payments')).status).toBe(403);
    expect((await entry('income', 'other_income')).status).toBe(201);
    await setRights(person, { rights: ['expense.record'] });
    expect((await entry('expense', 'supplier_payments')).status).toBe(201);
    // Calling an expense a refund needs that right too.
    expect((await entry('expense', 'refunds')).status).toBe(403);
  });

  it('selling below cost, or lowering a price once paid, needs the discount right', async () => {
    const person = await employeeWith(['booking.cost']);
    const book = (body: object) => api.post('/bookings', person.token, { customerName: 'عميل', type: 'hotel', ...body });
    expect((await book({ amount: 900, cost: 1000 })).status).toBe(403);
    const sold = await book({ amount: 1500, cost: 1000, paidAmount: 100, paymentMethod: 'Cash' });
    expect(sold.status).toBe(201);
    expect((await api.patch(`/bookings/${sold.json.id}`, person.token, { amount: 1400 })).status).toBe(403);
    expect((await api.patch(`/bookings/${sold.json.id}`, person.token, { amount: 1600 })).status).toBe(200);
    await setRights(person, { rights: ['booking.cost', 'price.discount'] });
    expect((await api.patch(`/bookings/${sold.json.id}`, person.token, { amount: 1400 })).status).toBe(200);
  });

  it('costs are left out of every answer for those who may not see them, and cannot be written', async () => {
    const blind = await employeeWith([]);
    const booking = await paidBooking(admin, 0, { cost: 4000 });
    const seen = (await api.get(`/bookings/${booking.id}`, blind.token)).json;
    expect(seen.amount).toBe(5000);
    expect(seen).not.toHaveProperty('cost');
    expect((await api.get('/bookings', blind.token)).json.items.every((b: object) => !('cost' in b))).toBe(true);
    expect((await api.get(`/bookings/${booking.id}`, admin.token)).json.cost).toBe(4000);
    // Writing a cost, or changing one, is refused; sending the price alone is not.
    expect((await api.post('/bookings', blind.token, { customerName: 'عميل', type: 'visa', amount: 100, cost: 50 })).status).toBe(403);
    expect((await api.patch(`/bookings/${booking.id}`, blind.token, { cost: 1 })).status).toBe(403);
    expect((await api.patch(`/bookings/${booking.id}`, blind.token, { notes: 'ملاحظة' })).status).toBe(200);
  });
});

describe('Umrah programmes', () => {
  const programme = { name: 'عمرة الحقوق', status: 'open', departure: '2027-03-01', capacity: 10, priceQuad: 100000, costFlight: 40000, costHotelQuad: 20000 };

  it('creating and changing a programme needs its right; its costs need the right to see profits', async () => {
    const person = await employeeWith([]);
    expect((await api.post('/umrah', person.token, programme)).status).toBe(403);
    await setRights(person, { rights: ['umrah.manage'] });
    expect((await api.post('/umrah', person.token, programme)).status).toBe(403); // the costs
    const { costFlight: _f, costHotelQuad: _h, ...withoutCosts } = programme;
    const made = await api.post('/umrah', person.token, withoutCosts);
    expect(made.status).toBe(201);
    expect((await api.patch(`/umrah/${made.json.id}`, person.token, { capacity: 12 })).status).toBe(200);
    expect((await api.patch(`/umrah/${made.json.id}`, person.token, { costFlightInfant: 1 })).status).toBe(403);
  });

  it('hides costs without the right, and refuses a price below the programme’s without the discount right', async () => {
    const pkg = (await api.post('/umrah', admin.token, programme)).json.id;
    const person = await employeeWith([]);
    const seen = (await api.get(`/umrah/${pkg}`, person.token)).json;
    expect(seen.priceQuad).toBe(100000);
    expect(Object.keys(seen).filter((field) => field.startsWith('cost'))).toEqual([]);
    expect((await api.get(`/umrah/${pkg}`, admin.token)).json.costFlight).toBe(40000);

    const customer = (await api.post('/customers', person.token, { name: 'معتمر الحقوق' })).json.id;
    const book = (price?: number) =>
      api.post(`/umrah/${pkg}/bookings`, person.token, { customerId: customer, pilgrims: [{ customerId: customer, roomType: 'quad', price }] });
    expect((await book(90000)).status).toBe(403);
    const booked = await book(110000);
    expect(booked.status).toBe(201);
    const pilgrims = (await api.get(`/umrah/${pkg}`, admin.token)).json.pilgrims as Array<{ id: string; customerId: string }>;
    const pilgrim = pilgrims.find((p) => p.customerId === customer)!.id;
    expect((await api.patch(`/umrah/pilgrims/${pilgrim}`, person.token, { price: 95000 })).status).toBe(403);
    expect((await api.patch(`/umrah/pilgrims/${pilgrim}`, person.token, { price: 105000 })).status).toBe(200);
  });

  it('an adult sold at a child’s price is a discount; a real child is not', async () => {
    const pkg = (await api.post('/umrah', admin.token, { ...programme, returnDate: '2027-03-15', priceChildNoBed: 60000 })).json.id;
    const person = await employeeWith([]);
    const born = async (dateOfBirth?: string) => (await api.post('/customers', person.token, { name: 'معتمر', dateOfBirth })).json.id;
    const asChild = (customerId: string) =>
      api.post(`/umrah/${pkg}/bookings`, person.token, { customerId, pilgrims: [{ customerId, roomType: 'quad', kind: 'child_no_bed' }] });
    // Twelve on the day of the return: an adult, unless the agency sets another age.
    const twelve = await born('2015-03-15');
    expect((await asChild(twelve)).status).toBe(403);
    expect((await asChild(await born('2015-03-16'))).json.total).toBe(60000);
    // Without a birth date, staff are believed.
    expect((await asChild(await born())).json.total).toBe(60000);
    expect((await api.patch('/settings', admin.token, { childAgeLimit: 13 })).json.childAgeLimit).toBe(13);
    expect((await asChild(twelve)).status).toBe(201);
    for (const childAgeLimit of [2, 19, 7.5]) expect((await api.patch('/settings', admin.token, { childAgeLimit })).status).toBe(400);
  });
});

describe('the money journal, report, deletes, activity log and exports', () => {
  it('without "whole journal", a person sees and adds up only their own entries', async () => {
    const own = await employeeWith([]);
    const other = await api.post('/finance', admin.token, { type: 'income', category: 'other_income', amount: 7777, method: 'Cash', date: today(), branchId });
    const mine = await api.post('/finance', own.token, { type: 'income', category: 'other_income', amount: 123, method: 'Cash', date: today() });
    const list = (await api.get('/finance?pageSize=100', own.token)).json.items as Array<{ id: string; createdById: string }>;
    expect(list.map((e) => e.id)).toContain(mine.json.id);
    expect(list.every((e) => e.createdById === own.user.id)).toBe(true);
    expect((await api.get(`/finance/${other.json.id}`, own.token)).status).toBe(404);

    await setRights(own, { rights: ['journal.all'] });
    const all = (await api.get('/finance?pageSize=100', own.token)).json.items as Array<{ id: string }>;
    expect(all.map((e) => e.id)).toContain(other.json.id);
  });

  it('the finance report follows "see profits": branch managers have it, employees do not', async () => {
    const manager = await api.addStaff(admin, 'branch_manager', branchId);
    const person = await api.addStaff(admin, 'employee', branchId);
    const report = (who: Session) => api.get(`/finance/report?from=${today()}&to=${today()}`, who.token);
    expect((await report(manager)).status).toBe(200);
    expect((await report(person)).status).toBe(403);
  });

  it('deleting a record and voiding an entry: admins, or those given the right', async () => {
    const person = await employeeWith([]);
    const customer = (await api.post('/customers', admin.token, { name: 'للحذف' })).json.id;
    expect((await api.del(`/customers/${customer}`, person.token)).status).toBe(403);
    await setRights(person, { rights: ['record.delete'] });
    expect((await api.del(`/customers/${customer}`, person.token)).status).toBe(200);

    const entry = (await api.post('/finance', admin.token, { type: 'income', category: 'other_income', amount: 10, method: 'Cash', date: today(), branchId })).json;
    const voidIt = () => api.post(`/finance/${entry.id}/void`, person.token, { reason: 'خطأ' });
    expect((await voidIt()).status).toBe(403);
    await setRights(person, { rights: ['entry.void', 'journal.all'] });
    expect((await voidIt()).status).toBe(200);
  });

  it('the activity log: branch managers read their branch; employees need the right', async () => {
    const manager = await api.addStaff(admin, 'branch_manager', branchId);
    const person = await api.addStaff(admin, 'employee', branchId);
    expect((await api.get('/activity', manager.token)).status).toBe(200);
    expect((await api.get('/activity', person.token)).status).toBe(403);
  });

  it('an export is refused without the right, and logged with it', async () => {
    const person = await employeeWith([]);
    const exported = () => api.post('/activity/exports', person.token, { list: 'manifest', rows: 12, subject: 'عمرة رمضان' });
    expect((await exported()).status).toBe(403);
    await setRights(person, { rights: ['list.export'] });
    expect((await exported()).status).toBe(204);
    expect((await api.post('/activity/exports', person.token, { list: 'everything', rows: 1 })).status).toBe(400);
    await new Promise((done) => setTimeout(done, 200)); // the log is written without waiting
    const { rows } = await api.db.query(`SELECT details, "detailsFr" FROM "ActivityLog" WHERE "userId" = $1 AND action = 'تصدير قائمة'`, [person.user.id]);
    expect(rows).toHaveLength(1);
    expect(rows[0].details).toBe('قائمة المعتمرين (عمرة رمضان): 12 سطر');
    expect(rows[0].detailsFr).toBe('la liste des pèlerins (عمرة رمضان)\u00a0: 12 lignes');
  });
});
