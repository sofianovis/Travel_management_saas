/**
 * Saving (docs/SAVING.md): the same save sent twice is recorded once, and an
 * edit never goes over what a colleague changed meanwhile.
 */
import { randomUUID } from 'node:crypto';
import { Api, Session, eventually, startApi } from './support/api.js';

let api: Api;
let admin: Session;
let employee: Session;
let colleague: Session;
let other: Session;

const TODAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Algiers' }).format(new Date());
const count = async (table: string, where = '"agencyId" = $1', value = admin.user.agencyId) =>
  Number((await api.db.query(`SELECT count(*) FROM "${table}" WHERE ${where}`, [value])).rows[0].count);
const lineOf = async (key: string) => (await api.db.query('SELECT * FROM "SavedRequest" WHERE "key" = $1', [key])).rows[0];
const make = async (path: string, body: object, who = admin) => {
  const res = await api.post(path, who.token, body);
  expect(res.status, JSON.stringify(res.json)).toBe(201);
  return res.json;
};
const newCustomer = (over: object = {}) => make('/customers', { name: 'كريم بن علي', phone: '0550112233', ...over });
const newBooking = (over: object = {}) => make('/bookings', { customerName: 'عميل', type: 'flight', amount: 50000, ...over });
const newPackage = (over: object = {}) => make('/umrah', { name: 'عمرة', status: 'open', capacity: 10, priceQuad: 100000, departure: '2027-05-10', ...over });

/** A record of the first run whose answer never came: the page has the key, the server the work. */
const loseAnswer = (key: string, over: { savedAt?: string | null; startedAt: string }) =>
  api.db.query('UPDATE "SavedRequest" SET "answeredAt" = NULL, "answer" = NULL, "savedAt" = $2, "startedAt" = $3 WHERE "key" = $1', [
    key, over.savedAt ?? null, over.startedAt,
  ]);
const ago = (seconds: number) => new Date(Date.now() - seconds * 1000).toISOString();

beforeAll(async () => {
  api = await startApi();
  admin = await api.registerAgency('saving');
  other = await api.registerAgency('saving-b');
  employee = await api.addStaff(admin, 'employee', admin.user.branchId);
  colleague = await api.addStaff(admin, 'employee', admin.user.branchId);
});
afterAll(() => api?.stop());

describe('the same save sent twice', () => {
  it('records one payment, and gives the same answer', async () => {
    const booking = await newBooking();
    const key = randomUUID();
    const pay = () => api.save(`/bookings/${booking.id}/payments`, employee.token, { direction: 'payment', amount: 20000, method: 'Cash' }, key);
    const [first, second] = [await pay(), await pay()];
    expect(first.status).toBe(200);
    expect(second).toMatchObject({ status: 200, json: first.json });
    expect((await api.get(`/bookings/${booking.id}`, admin.token)).json.paidAmount).toBe(20000);
    // A new window is a new payment.
    expect((await api.save(`/bookings/${booking.id}/payments`, employee.token, { direction: 'payment', amount: 20000, method: 'Cash' }, randomUUID())).status).toBe(200);
    expect((await api.get(`/bookings/${booking.id}`, admin.token)).json.paidAmount).toBe(40000);
  });

  it('records one customer, booking, expense, programme and flight', async () => {
    const leg = (origin: string, destination: string, date: string) => ({ origin, destination, date });
    const saves: Array<[string, string, object]> = [
      ['Customer', '/customers', { name: 'مرة واحدة' }],
      ['GeneralBooking', '/bookings', { customerName: 'مرة', type: 'visa', amount: 9000, paidAmount: 3000, paymentMethod: 'Cash' }],
      ['FinanceTransaction', '/finance', { type: 'expense', category: 'operating_costs', amount: 700, date: TODAY, method: 'Cash' }],
      ['UmrahPackage', '/umrah', { name: 'مرة', status: 'draft' }],
      ['UmrahFlight', '/umrah/flights', { outbound: [leg('ALG', 'JED', '2027-05-01')], return: [leg('MED', 'ALG', '2027-05-15')] }],
      ['Branch', '/settings/branches', { name: 'فرع مرة' }],
    ];
    for (const [table, path, body] of saves) {
      const before = await count(table);
      const key = randomUUID();
      const answers = [await api.save(path, admin.token, body, key), await api.save(path, admin.token, body, key)];
      expect(answers.map(({ status }) => status), `${path} ${JSON.stringify(answers[0].json)}`).toEqual([201, 201]);
      expect(answers[1].json).toEqual(answers[0].json);
      expect(await count(table), path).toBe(before + 1);
    }
  });

  it('records one when both arrive at the same moment', async () => {
    const booking = await newBooking();
    const key = randomUUID();
    const twice = await Promise.all([1, 2, 3, 4].map(() =>
      api.save(`/bookings/${booking.id}/payments`, employee.token, { direction: 'payment', amount: 10000, method: 'Cash' }, key)));
    expect(twice.map(({ status }) => status)).toEqual([200, 200, 200, 200]);
    expect((await api.get(`/bookings/${booking.id}`, admin.token)).json.paidAmount).toBe(10000);
    expect(await count('FinanceTransaction', '"bookingId" = $1', booking.id)).toBe(1);
  });

  it('records one Umrah booking, payment and withdrawal', async () => {
    const pkg = await newPackage();
    const [one, two] = [await newCustomer(), await newCustomer()];
    const twice = async (path: string, body: object) => {
      const key = randomUUID();
      const first = await api.save(path, admin.token, body, key);
      expect([200, 201], JSON.stringify(first.json)).toContain(first.status);
      const second = await api.save(path, admin.token, body, key);
      expect(second).toMatchObject({ status: first.status, json: first.json });
      return first.json;
    };
    const booking = await twice(`/umrah/${pkg.id}/bookings`, {
      customerId: one.id, pilgrims: [one, two].map(({ id }) => ({ customerId: id, roomType: 'quad' })), paidAmount: 50000, paymentMethod: 'Cash',
    });
    await twice(`/umrah/bookings/${booking.id}/payments`, { direction: 'payment', amount: 30000, method: 'Cash' });
    const { pilgrims, bookings } = (await api.get(`/umrah/${pkg.id}`, admin.token)).json;
    expect(pilgrims).toHaveLength(2);
    expect(bookings).toHaveLength(1);
    expect(bookings[0].paidAmount).toBe(80000);
    await twice(`/umrah/bookings/${booking.id}/withdraw`, { pilgrimIds: [pilgrims[0].id], refundAmount: 0 });
    expect((await api.get(`/umrah/${pkg.id}`, admin.token)).json.pilgrims).toHaveLength(1);
  });

  it('refuses another save with a used key, and a key that is not one', async () => {
    const key = randomUUID();
    expect((await api.save('/customers', admin.token, { name: 'أول' }, key)).status).toBe(201);
    const second = await api.save('/customers', admin.token, { name: 'ثان' }, key);
    expect(second).toMatchObject({ status: 409, json: { code: 'already_saved' } });
    expect((await api.save('/customers', admin.token, { name: 'ثان' }, 'abc')).status).toBe(400);
    expect(await count('Customer', '"agencyId" = $1 AND "name" = \'ثان\'')).toBe(0);
  });

  it('keeps nothing of a refused save: corrected, it goes through with the same key', async () => {
    const booking = await newBooking({ amount: 1000 });
    const key = randomUUID();
    const pay = (amount: number) => api.save(`/bookings/${booking.id}/payments`, admin.token, { direction: 'payment', amount, method: 'Cash' }, key);
    expect((await pay(5000)).status).toBeGreaterThanOrEqual(400);
    expect(await lineOf(key)).toBeUndefined();
    expect((await pay(1000)).status).toBe(200);
  });

  it('keeps nothing of a cancelled entry that a colleague changed at the same moment', async () => {
    const entry = await make('/finance', { type: 'expense', category: 'operating_costs', amount: 900, method: 'Cash', date: TODAY });
    const keys = [randomUUID(), randomUUID()];
    const send = (key: string) => api.save(`/finance/${entry.id}/void`, admin.token, { reason: 'خطأ' }, key);
    // Held until both have read it as it was: one then finds it changed.
    await api.db.query('BEGIN');
    await api.db.query('SELECT 1 FROM "FinanceTransaction" WHERE "id" = $1 FOR UPDATE', [entry.id]);
    const both = Promise.all(keys.map(send));
    await new Promise((resolve) => setTimeout(resolve, 700));
    await api.db.query('COMMIT');
    const statuses = (await both).map(({ status }) => status);
    expect([...statuses].sort()).toEqual([200, 409]);
    const refused = keys[statuses.indexOf(409)];
    expect(await lineOf(refused)).toBeUndefined();
    expect((await send(refused)).json.code).not.toBe('already_saved');
  });

  it('belongs to one person: the key of someone else gives nothing away', async () => {
    const key = randomUUID();
    const mine = await api.save('/customers', admin.token, { name: 'سر الوكالة' }, key);
    const theirs = await api.save('/customers', other.token, { name: 'سر الوكالة' }, key);
    expect(theirs.status).toBe(201);
    expect(theirs.json.id).not.toBe(mine.json.id);
  });

  it('says it is recorded when the first answer is lost for good, and never records it again', async () => {
    const key = randomUUID();
    const save = () => api.save('/customers', admin.token, { name: 'انقطع' }, key);
    await save();
    await loseAnswer(key, { savedAt: ago(60), startedAt: ago(61) });
    expect(await save()).toMatchObject({ status: 409, json: { code: 'already_saved' } });
    expect(await count('Customer', '"agencyId" = $1 AND "name" = \'انقطع\'')).toBe(1);
  });

  it('takes over from a server that stopped before recording anything', async () => {
    const key = randomUUID();
    const save = () => api.save('/customers', admin.token, { name: 'توقف' }, key);
    await save();
    await api.db.query('DELETE FROM "Customer" WHERE "name" = $1', ['توقف']);
    await loseAnswer(key, { startedAt: ago(31) });
    expect((await save()).status).toBe(201);
    expect(await count('Customer', '"agencyId" = $1 AND "name" = \'توقف\'')).toBe(1);
  });

  it('keeps no password, readable or not', async () => {
    const key = randomUUID();
    const password = `Aa1!${randomUUID()}`;
    const res = await api.save('/settings/users', admin.token, { name: 'موظف', email: `once-${key}@example.invalid`, password, role: 'employee', branchId: admin.user.branchId }, key);
    expect(res.status, JSON.stringify(res.json)).toBe(201);
    expect(JSON.stringify(await lineOf(key))).not.toContain(password);
    expect(JSON.stringify((await lineOf(key)).answer)).not.toMatch(/password|\$2[aby]\$/);
  });
});

describe('two people on one customer', () => {
  const edit = (id: string, who: Session, body: object) => api.patch(`/customers/${id}`, who.token, body);

  it('keeps both changes when they changed different things', async () => {
    const { id } = await newCustomer({ address: 'وهران' });
    expect((await edit(id, employee, { phone: '0661223344', base: { phone: '0550112233' } })).status).toBe(200);
    const res = await edit(id, colleague, { address: 'الجزائر', base: { address: 'وهران' } });
    expect(res).toMatchObject({ status: 200, json: { phone: '0661223344', address: 'الجزائر' } });
  });

  it('refuses the second change of the same thing, with who and when, and records nothing of it', async () => {
    const { id } = await newCustomer({ address: 'وهران' });
    await edit(id, employee, { phone: '0661223344', base: { phone: '0550112233' } });
    const res = await edit(id, colleague, { phone: '0770334455', address: 'الجزائر', base: { phone: '0550112233', address: 'وهران' } });
    expect(res.status).toBe(409);
    expect(res.json).toMatchObject({
      code: 'changed_meanwhile', changes: [{ field: 'phone', by: employee.user.name, own: false }], current: { id, phone: '0661223344', address: 'وهران' },
    });
    expect(Date.now() - Date.parse(res.json.changes[0].at)).toBeLessThan(60_000);
    expect(res.json.message).toContain(employee.user.name);
    expect((await api.get(`/customers/${id}`, admin.token)).json).toMatchObject({ phone: '0661223344', address: 'وهران' });
    // Having seen it, they decide.
    expect((await edit(id, colleague, { phone: '0770334455', base: { phone: res.json.current.phone } })).status).toBe(200);
  });

  it('lets one of two at the same moment through', async () => {
    const { id } = await newCustomer();
    const results = await Promise.all(['0550000001', '0550000002', '0550000003'].map((phone, i) => edit(id, [admin, employee, colleague][i], { phone, base: { phone: '0550112233' } })));
    expect(results.map(({ status }) => status).sort()).toEqual([200, 409, 409]);
  });

  it('accepts the same edit sent again', async () => {
    const { id } = await newCustomer();
    const send = () => edit(id, employee, { phone: '0661223344', passportExpiry: '2030-01-02', base: { phone: '0550112233', passportExpiry: null } });
    expect([(await send()).status, (await send()).status]).toEqual([200, 200]);
  });

  it('never deletes a scan added meanwhile', async () => {
    const { id } = await newCustomer();
    const upload = async () => {
      const form = new FormData();
      form.append('purpose', 'customer_passport');
      form.append('file', new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...Array.from({ length: 64 }, () => 1)])]), 'p.jpg');
      const res = await fetch(`${api.base}/files`, { method: 'POST', headers: { Authorization: `Bearer ${admin.token}` }, body: form });
      return ((await res.json()) as { id: string }).id;
    };
    const [theirs, mine] = [await upload(), await upload()];
    expect((await edit(id, employee, { passportFileId: theirs, base: { passportFileId: null } })).status).toBe(200);
    // The page of the second person never showed that scan.
    expect(await edit(id, colleague, { passportFileId: mine, base: { passportFileId: null } })).toMatchObject({ status: 409, json: { changes: [{ field: 'passportFileId' }] } });
    expect((await edit(id, colleague, { phone: '0661223344', base: { phone: '0550112233' } })).status).toBe(200);
    expect(await count('StoredFile', '"id" = $1', theirs)).toBe(1);
    // Replaced knowingly, it goes.
    expect((await edit(id, colleague, { passportFileId: mine, base: { passportFileId: theirs } })).status).toBe(200);
    await eventually(async () => expect(await count('StoredFile', '"id" = $1', theirs)).toBe(0));
  });

  it('puts tags and notes together', async () => {
    const note = (id: string) => ({ id, text: `ملاحظة ${id}`, date: '2026-12-27', isDone: false });
    const { id, followUps, tags } = await newCustomer({ tags: ['VIP'], followUps: [note('1')] });
    const base = { tags, followUps };
    await edit(id, employee, { tags: ['VIP', 'أ'], followUps: [note('1'), note('2')], base });
    const res = await edit(id, colleague, { tags: ['VIP', 'ب'], followUps: [{ ...note('1'), isDone: true }, note('3')], base });
    expect(res.status).toBe(200);
    expect([...res.json.tags].sort()).toEqual(['VIP', 'أ', 'ب'].sort());
    expect(res.json.followUps.map((n: any) => [n.id, n.isDone]).sort()).toEqual([['1', true], ['2', false], ['3', false]]);
  });

  it('puts the first notes and tags of two people together, on a customer added without any', async () => {
    const { id, followUps } = await newCustomer();
    expect(followUps).toBeNull();
    const note = (key: string) => ({ id: key, text: 'ملاحظة', date: '2026-12-27', isDone: false });
    const base = { followUps: null, tags: null };
    expect((await edit(id, employee, { followUps: [note('1')], tags: ['أ'], base })).status).toBe(200);
    const res = await edit(id, colleague, { followUps: [note('2')], tags: ['ب'], base });
    expect(res.status, JSON.stringify(res.json)).toBe(200);
    expect(res.json.followUps.map((n: { id: string }) => n.id).sort()).toEqual(['1', '2']);
    expect([...res.json.tags].sort()).toEqual(['أ', 'ب'].sort());
  });

  it('takes the longest list of notes, sent as it was and as it is', async () => {
    const followUps = Array.from({ length: 200 }, (_, i) => ({ id: String(i), text: 'م'.repeat(1000), date: '2026-12-27', isDone: false }));
    const { id } = await newCustomer();
    expect((await edit(id, employee, { followUps, base: { followUps: null } })).status).toBe(200);
    const res = await edit(id, employee, { followUps: followUps.map((n) => ({ ...n, isDone: true })), base: { followUps } });
    expect(res.status).toBe(200);
  });
});

describe('two people on the other records', () => {
  /** The same field changed by one, then by the other from an older page. */
  const race = async (path: string, field: string, base: unknown, first: unknown, second: unknown) => {
    const one = await api.patch(path, admin.token, { [field]: first, base: { [field]: base } });
    expect(one.status, `${path} ${JSON.stringify(one.json)}`).toBe(200);
    const again = await api.patch(path, admin.token, { [field]: first, base: { [field]: base } });
    expect(again.status, `${path} again ${JSON.stringify(again.json)}`).toBe(200);
    const two = await api.patch(path, admin.token, { [field]: second, base: { [field]: base } });
    expect(two, path).toMatchObject({ status: 409, json: { code: 'changed_meanwhile', changes: [{ field, own: true }] } });
    const retried = await api.patch(path, admin.token, { [field]: second, base: { [field]: two.json.current[field] } });
    expect(retried.status, `${path} retried ${JSON.stringify(retried.json)}`).toBe(200);
  };

  it('booking', async () => {
    const booking = await newBooking({ date: '2027-02-01' });
    await race(`/bookings/${booking.id}`, 'date', '2027-02-01', '2027-02-02', '2027-02-03');
    await race(`/bookings/${booking.id}`, 'amount', 50000, 60000.5, 70000);
    await race(`/bookings/${booking.id}`, 'status', booking.status, 'confirmed', 'pending');
  });

  it('finance entry', async () => {
    const entry = await make('/finance', { type: 'expense', category: 'operating_costs', amount: 700, date: TODAY, method: 'Cash', notes: 'أ' });
    await race(`/finance/${entry.id}`, 'notes', 'أ', 'ب', 'ج');
  });

  it('programme: name, hotels, days and terms as the page reads them', async () => {
    const terms = (value: number) => ({ deposit: { unit: 'percent', value }, steps: [] });
    const { id } = await newPackage({ terms: terms(30), stays: [{ city: 'makkah', hotel: 'أ', nights: 5 }], days: [{ day: 1, details: 'أ' }] });
    const read = async () => (await api.get(`/umrah/${id}`, admin.token)).json;
    const page = await read();
    await race(`/umrah/${id}`, 'name', page.name, 'ب', 'ج');
    const { base: _base, claim: _claim, ...shown } = page.terms;
    await race(`/umrah/${id}`, 'terms', shown, terms(40), terms(50));
    await race(`/umrah/${id}`, 'days', page.days, [{ day: 1, details: 'ب' }], [{ day: 1, details: 'ج' }]);
    await race(`/umrah/${id}`, 'stays', page.stays, [{ city: 'makkah', hotel: 'ب', nights: 5 }], [{ city: 'makkah', hotel: 'ج', nights: 5 }]);
  });

  it('does not put a programme on sale without the price a colleague removed', async () => {
    const { id } = await newPackage({ status: 'draft' });
    expect((await api.patch(`/umrah/${id}`, admin.token, { priceQuad: 0, base: { priceQuad: 100000 } })).status).toBe(200);
    expect((await api.patch(`/umrah/${id}`, admin.token, { status: 'open', base: { status: 'draft' } })).status).toBe(400);
    expect((await api.patch(`/umrah/${id}`, admin.token, { status: 'open', priceQuad: 5, base: { status: 'draft', priceQuad: 0 } })).status).toBe(200);
  });

  it('does not take the price or the date of a programme a colleague just put on sale', async () => {
    const { id } = await newPackage({ status: 'draft' });
    expect((await api.patch(`/umrah/${id}`, admin.token, { status: 'open', base: { status: 'draft' } })).status).toBe(200);
    expect((await api.patch(`/umrah/${id}`, admin.token, { priceQuad: 0, base: { priceQuad: 100000 } })).status).toBe(400);
    expect((await api.patch(`/umrah/${id}`, admin.token, { departure: '', base: { departure: '2027-05-10' } })).status).toBe(400);
    // One on sale from before this rule can still be edited, and closed.
    await api.db.query('UPDATE "UmrahPackage" SET "priceQuad" = 0 WHERE "id" = $1', [id]);
    expect((await api.patch(`/umrah/${id}`, admin.token, { capacity: 12, base: { capacity: 10 } })).status).toBe(200);
    expect((await api.patch(`/umrah/${id}`, admin.token, { status: 'closed', base: { status: 'open' } })).status).toBe(200);
  });

  it('flight: what is not sent stays', async () => {
    const leg = (origin: string, destination: string, date: string) => ({ origin, destination, date });
    const flight = await make('/umrah/flights', { seats: 40, notes: 'أ', outbound: [leg('ALG', 'JED', '2027-05-01')], return: [leg('MED', 'ALG', '2027-05-15')] });
    const path = `/umrah/flights/${flight.id}`;
    await race(path, 'notes', 'أ', 'ب', 'ج');
    expect((await api.get(path, admin.token)).json).toMatchObject({ seats: 40, notes: 'ج', departure: '2027-05-01', returnDate: '2027-05-15' });
    await race(path, 'outbound', flight.outbound, [leg('ORN', 'JED', '2027-05-02')], [leg('ORN', 'MED', '2027-05-03')]);
    expect((await api.get(path, admin.token)).json).toMatchObject({ seats: 40, departure: '2027-05-03', returnDate: '2027-05-15' });
    expect((await api.get(path, other.token)).status).toBe(404);
  });

  it('branch and staff account, with rights as the page shows them', async () => {
    const branch = await make('/settings/branches', { name: 'فرع', phone: '0550000001' });
    await race(`/settings/branches/${branch.id}`, 'phone', '0550000001', '0550000002', '0550000003');
    const staff = (await api.get('/settings/users', admin.token)).json.find((u: { id: string }) => u.id === colleague.user.id);
    await race(`/settings/users/${staff.id}`, 'name', staff.name, 'اسم ثان', 'اسم ثالث');
    await race(`/settings/users/${staff.id}`, 'rights', staff.rights, ['booking.cost', 'price.discount'], ['price.discount']);
  });

  it('payment dates of an Umrah booking', async () => {
    const pkg = await newPackage();
    const { id: customerId } = await newCustomer();
    const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
    const plan = (n: number) => [{ dueOn: inDays(n), amount: 100000 }];
    const booking = await make(`/umrah/${pkg.id}/bookings`, { customerId, pilgrims: [{ customerId, roomType: 'quad' }], instalments: plan(10) });
    const path = `/umrah/bookings/${booking.id}/instalments`;
    const send = (instalments: object, base: object) => api.patch(path, admin.token, { instalments, base: { instalments: base } });
    expect((await send(plan(12), plan(10))).status).toBe(200);
    expect((await send(plan(12), plan(10))).status).toBe(200);
    expect(await send(plan(14), plan(10))).toMatchObject({ status: 409, json: { code: 'changed_meanwhile' } });
    expect((await send(plan(14), plan(12))).status).toBe(200);
    // A payment moved the amounts since: the last person to edit the dates is not the one to name.
    expect((await api.post(`/umrah/bookings/${booking.id}/payments`, admin.token, { direction: 'payment', amount: 1000, method: 'Cash' })).status).toBe(200);
    expect((await send(plan(16), plan(14))).json).toMatchObject({ code: 'changed_meanwhile', changes: [{ field: 'instalments', by: null, own: false, at: null }] });
  });

  it('never shows a hidden cost in a refusal, nor says whether a guess is right', async () => {
    expect((await api.patch(`/settings/users/${employee.user.id}`, admin.token, { rights: ['price.discount'] })).status).toBe(200);
    const booking = await newBooking({ cost: 1200, notes: 'أ' });
    await api.patch(`/bookings/${booking.id}`, admin.token, { notes: 'ب', base: { notes: 'أ' } });
    const res = await api.patch(`/bookings/${booking.id}`, employee.token, { notes: 'ج', base: { notes: 'أ' } });
    expect(res.status).toBe(409);
    expect(JSON.stringify(res.json)).not.toContain('1200');
    expect(res.json.current).not.toHaveProperty('cost');
    const guesses = await Promise.all([1200, 999].map((cost) => api.patch(`/bookings/${booking.id}`, employee.token, { cost: 5, base: { cost } })));
    expect(guesses[0].status).toBe(guesses[1].status);
    expect(guesses[0].json).toEqual(guesses[1].json);
  });
});
