/**
 * Customers list contract (roadmap step 14): paging, server search, the
 * light summary for other pages, the header counts, the detail view's
 * history, English value keys, and the "no delete with history" rule.
 */
import { Api, Session, startApi } from './support/api.js';

let api: Api;
let a: Session;
let b: Session;

const isoDay = (offsetDays: number) => new Date(Date.now() + offsetDays * 86_400_000).toISOString().slice(0, 10);

beforeAll(async () => {
  api = await startApi();
  a = await api.registerAgency('customers');
  b = await api.registerAgency('other');

  // 30 plain customers, then a few with distinctive data.
  for (let i = 1; i <= 30; i++) {
    await api.post('/customers', a.token, { name: `عميل رقم ${i}` });
  }
  await api.post('/customers', a.token, { name: 'كريم', nameLatin: 'Karim BENALI', type: 'VIP', passportExpiry: isoDay(100) });
  await api.post('/customers', a.token, { name: 'شركة النور', type: 'Corporate', phone: '0661 22 33 44', passportExpiry: isoDay(200) });
  await api.post('/customers', a.token, { name: 'جواز منتهي', passport: 'AB123456', passportExpiry: isoDay(-5) });
  await api.post('/customers', b.token, { name: 'Karim of another agency', type: 'VIP' });
});
afterAll(() => api?.stop());

describe('GET /customers (paged)', () => {
  it('returns 25 rows by default with the total, newest first', async () => {
    const res = await api.get('/customers', a.token);
    expect(res.status).toBe(200);
    expect(res.json).toMatchObject({ total: 33, page: 1, pageSize: 25 });
    expect(res.json.items).toHaveLength(25);
    expect(res.json.items[0].name).toBe('جواز منتهي');
    // The list no longer carries every payment of every customer.
    expect(res.json.items[0].financeTransactions).toBeUndefined();
  });

  it('pages do not overlap and cover every row', async () => {
    const one = (await api.get('/customers?page=1&pageSize=20', a.token)).json;
    const two = (await api.get('/customers?page=2&pageSize=20', a.token)).json;
    expect(two.items).toHaveLength(13);
    const ids = new Set([...one.items, ...two.items].map((c: { id: string }) => c.id));
    expect(ids.size).toBe(33);
  });

  it('searches names (Latin, any case), phones and passports on the server', async () => {
    const latin = (await api.get('/customers?search=karim%20ben', a.token)).json;
    expect(latin.items.map((c: { name: string }) => c.name)).toEqual(['كريم']);
    expect((await api.get(`/customers?search=${encodeURIComponent('0661 22')}`, a.token)).json.total).toBe(1);
    expect((await api.get('/customers?search=ab1234', a.token)).json.total).toBe(1);
    expect((await api.get('/customers?search=nothing-like-this', a.token)).json).toMatchObject({ total: 0, items: [] });
  });

  it('finds a name without its hamza, its words in any order, and a phone in any form', async () => {
    const agency = await api.registerAgency('customers-spelling');
    await api.post('/customers', agency.token, { name: 'أسماء بن علي', phone: '0550 11 22 33' });
    await api.post('/customers', agency.token, { name: 'سمير حداد', type: 'VIP' });
    const found = async (search: string, more = '') =>
      (await api.get(`/customers?search=${encodeURIComponent(search)}${more}`, agency.token)).json.items.map((c: { name: string }) => c.name);
    for (const typed of ['اسماء', 'علي أسماء', '+213550112233', '٠٥٥٠١١']) expect(await found(typed), typed).toEqual(['أسماء بن علي']);
    expect(await found('سمير', '&type=VIP')).toEqual(['سمير حداد']);
    expect(await found('سمير', '&type=Corporate')).toEqual([]);
  });

  it('pages what a search finds, in the order of the list', async () => {
    const one = (await api.get(`/customers?search=${encodeURIComponent('عميل')}&pageSize=20`, a.token)).json;
    const two = (await api.get(`/customers?search=${encodeURIComponent('عميل')}&pageSize=20&page=2`, a.token)).json;
    expect([one.total, one.items.length, two.items.length]).toEqual([30, 20, 10]);
    expect(one.items[0].name).toBe('عميل رقم 30');
    expect(two.items.at(-1).name).toBe('عميل رقم 1');
  });

  it('filters by type', async () => {
    const vip = (await api.get('/customers?type=VIP', a.token)).json;
    expect(vip.total).toBe(1);
    expect(vip.items[0].name).toBe('كريم');
  });

  it('refuses bad paging values and unknown types', async () => {
    for (const q of ['page=0', 'page=abc', 'pageSize=101', 'pageSize=0', 'type=عادي']) {
      expect((await api.get(`/customers?${encodeURI(q)}`, a.token)).status, q).toBe(400);
    }
  });
});

describe('GET /customers/summary and /customers/stats', () => {
  it('summary lists every customer with light fields only', async () => {
    const res = await api.get('/customers/summary', a.token);
    expect(res.status).toBe(200);
    expect(res.json).toHaveLength(33);
    expect(Object.keys(res.json[0]).sort()).toEqual(
      ['dateOfBirth', 'familyId', 'familyRelation', 'id', 'joined', 'name', 'nameLatin', 'passport', 'phone', 'tags', 'type'].sort(),
    );
    expect(res.json.map((c: { name: string }) => c.name)).not.toContain('Karim of another agency');
  });

  it('stats counts types and passports expiring within 180 days (not expired ones)', async () => {
    const res = await api.get('/customers/stats', a.token);
    expect(res.status).toBe(200);
    expect(res.json).toEqual({ total: 33, vip: 1, corporate: 1, passportsExpiring: 1 });
  });
});

describe('customer keys, detail and delete', () => {
  it('stores English keys and refuses the old Arabic codes', async () => {
    const ok = await api.post('/customers', a.token, { name: 'سارة', gender: 'female', type: 'Regular' });
    expect(ok.status).toBe(201);
    expect(ok.json).toMatchObject({ gender: 'female', type: 'Regular' });
    expect((await api.post('/customers', a.token, { name: 'قديم', gender: 'أنثى' })).status).toBe(400);
    expect((await api.post('/customers', a.token, { name: 'قديم', type: 'عادي' })).status).toBe(400);
    // The column default is the English key too.
    expect((await api.post('/customers', a.token, { name: 'بدون نوع' })).json.type).toBe('Regular');
  });

  it('detail leaves money to the account; delete is refused while history exists', async () => {
    const customer = (await api.post('/customers', a.token, { name: 'له سجل' })).json;
    const payment = await api.post('/finance', a.token, {
      type: 'income', category: 'flight_sales', amount: 1500, method: 'Cash', date: isoDay(0), status: 'confirmed', customerId: customer.id,
    });
    expect(payment.status).toBe(201);

    const detail = (await api.get(`/customers/${customer.id}`, a.token)).json;
    expect(detail.financeTransactions).toBeUndefined();
    expect((await api.get(`/finance/customers/${customer.id}`, a.token)).json.entries.map((t: { id: string }) => t.id)).toEqual([payment.json.id]);
    expect(detail.pilgrims).toEqual([]);

    const refused = await api.del(`/customers/${customer.id}`, a.token);
    expect(refused.status).toBe(409);
    expect(refused.json.message).toContain('مدفوعات: 1');
    expect((await api.get(`/customers/${customer.id}`, a.token)).status).toBe(200);

    const clean = (await api.post('/customers', a.token, { name: 'بلا سجل' })).json;
    expect((await api.del(`/customers/${clean.id}`, a.token)).status).toBe(200);
  });
});
