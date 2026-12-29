/**
 * Bookings list contract (roadmap step 14): paging, server search, filters
 * and sorting, the header numbers, the light summary, and booking numbers.
 * Payments and cancelling are in ledger.e2e-spec.ts; branch and tenant
 * scope in their own specs.
 */
import { Api, businessToday, Session, startApi } from './support/api.js';

let api: Api;
let a: Session;
let b: Session;

const year = businessToday().slice(0, 4);

/** A day relative to today in Algiers, as "YYYY-MM-DD". */
function day(offset: number): string {
  const date = new Date(`${businessToday()}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

const list = async (query = '') => (await api.get(`/bookings${query}`, a.token)).json;
const names = (page: { items: Array<{ customerName: string }> }) => page.items.map((x) => x.customerName).sort();

beforeAll(async () => {
  api = await startApi();
  a = await api.registerAgency('bookings');
  b = await api.registerAgency('bookings-other');
  const book = (s: Session, body: object) => api.post('/bookings', s.token, { customerName: 'عميل', type: 'flight', amount: 1000, ...body });

  // 26 plain bookings travelling far ahead, then distinctive ones.
  for (let i = 1; i <= 26; i++) await book(a, { customerName: `مسافر ${i}`, date: day(200 + i), paidAmount: 1000 });
  await book(a, { customerName: 'اليوم', type: 'hotel', destination: 'Istanbul', date: day(0), amount: 5000, paidAmount: 2000, status: 'confirmed' });
  await book(a, { customerName: 'بعد ستة أيام', type: 'visa', pnr: 'X7Y8Z9', date: day(6), amount: 300, status: 'confirmed' });
  await book(a, { customerName: 'بعد سبعة أيام', provider: 'Air Algérie', phone: '0661 22 33 44', date: day(7), amount: 90000.5 });
  const cancelled = (await book(a, { customerName: 'ملغي', type: 'transport', amount: 7000, paidAmount: 500 })).json;
  await api.post(`/bookings/${cancelled.id}/cancel`, a.token, { refundAmount: 0 });
  await book(b, { customerName: 'وكالة أخرى', pnr: 'X7Y8Z9' });

  // One booking made 10 days ago, by the database's clock.
  await api.db.query(`UPDATE "GeneralBooking" SET "createdAt" = "createdAt" - interval '10 days' WHERE "agencyId" = $1 AND "customerName" = 'مسافر 1'`, [
    a.user.agencyId,
  ]);
});
afterAll(() => api?.stop());

describe('GET /bookings (paged)', () => {
  it('returns 25 rows by default, newest first, with who made each', async () => {
    const page = await list();
    expect(page).toMatchObject({ total: 30, page: 1, pageSize: 25 });
    expect(page.items).toHaveLength(25);
    expect(page.items[0]).toMatchObject({ customerName: 'ملغي', status: 'cancelled', createdBy: { name: a.user.name } });
    const rest = await list('?page=2');
    expect(new Set([...page.items, ...rest.items].map((x: { id: string }) => x.id)).size).toBe(30);
    expect(rest.items.at(-1).customerName).toBe('مسافر 1');
  });

  it('searches number, name, phone, PNR, destination and provider, any case', async () => {
    expect(names(await list('?search=x7y8'))).toEqual(['بعد ستة أيام']);
    expect(names(await list('?search=istan'))).toEqual(['اليوم']);
    expect(names(await list('?search=air'))).toEqual(['بعد سبعة أيام']);
    expect(names(await list(`?search=${encodeURIComponent('0661 22')}`))).toEqual(['بعد سبعة أيام']);
    expect(names(await list(`?search=b-${year}-0027`))).toEqual(['اليوم']);
  });

  it('filters by type, status and payment', async () => {
    expect(names(await list('?type=visa'))).toEqual(['بعد ستة أيام']);
    expect(names(await list('?status=confirmed'))).toEqual(['اليوم', 'بعد ستة أيام'].sort());
    expect(names(await list('?paymentStatus=unpaid'))).toEqual(['بعد ستة أيام', 'بعد سبعة أيام'].sort());
    // The cancelled booking's kept fee is not money to chase...
    expect(names(await list('?paymentStatus=partial'))).toEqual(['اليوم']);
    // ...unless cancelled bookings are asked for.
    expect(names(await list('?paymentStatus=partial&status=cancelled'))).toEqual(['ملغي']);
  });

  it('filters by period, on the travel date or the booking date', async () => {
    expect(names(await list('?period=today'))).toEqual(['اليوم']);
    expect(names(await list('?period=week&dateField=travel'))).toEqual(['اليوم', 'بعد ستة أيام'].sort());
    expect((await list('?period=today&dateField=booked')).total).toBe(29);
    expect((await list('?period=week&dateField=booked')).total).toBe(29);
  });

  it('sorts by price and travel date, bookings without a date last', async () => {
    expect((await list('?sort=amount&direction=desc')).items[0].customerName).toBe('بعد سبعة أيام');
    expect((await list('?sort=amount&direction=asc')).items[0].customerName).toBe('بعد ستة أيام');
    expect((await list('?sort=date&direction=asc')).items[0].customerName).toBe('اليوم');
    for (const direction of ['asc', 'desc']) {
      expect((await list(`?sort=date&direction=${direction}&page=2`)).items.at(-1).customerName).toBe('ملغي');
    }
  });

  it('refuses unknown filter values', async () => {
    for (const q of ['type=طيران', 'status=done', 'paymentStatus=x', 'period=year', 'dateField=paid', 'sort=cost', 'direction=up', 'page=0', 'pageSize=101']) {
      expect((await api.get(`/bookings?${encodeURI(q)}`, a.token)).status, q).toBe(400);
    }
  });
});

describe('GET /bookings/stats and /bookings/summary', () => {
  it('counts today, waiting and owed, leaving cancelled bookings out of what is owed', async () => {
    const res = await api.get('/bookings/stats', a.token);
    expect(res.status).toBe(200);
    // Owed: 3000 (hotel) + 300 (visa) + 90000.50; the 26 plain ones are paid.
    expect(res.json).toEqual({ bookedToday: 29, pending: 27, outstanding: 93300.5, late: 0 });
  });

  it('answers zeros for an agency with no bookings', async () => {
    const empty = await api.registerAgency('bookings-empty');
    expect((await api.get('/bookings/stats', empty.token)).json).toEqual({ bookedToday: 0, pending: 0, outstanding: 0, late: 0 });
  });

  it('summary lists every booking with light fields only', async () => {
    const rows = (await api.get('/bookings/summary', a.token)).json;
    expect(rows).toHaveLength(30);
    expect(Object.keys(rows[0]).sort()).toEqual(
      ['amount', 'createdAt', 'customerId', 'customerName', 'date', 'id', 'paidAmount', 'phone', 'pnr', 'reference', 'status', 'type'].sort(),
    );
  });
});

describe('booking numbers', () => {
  it('count up per agency', async () => {
    const summary = (await api.get('/bookings/summary', b.token)).json;
    expect(summary.map((x: { reference: string }) => x.reference)).toEqual([`B-${year}-0001`]);
  });

  it('stay unique when several bookings are saved at once, and a refused one uses no number', async () => {
    const book = (body: object) => api.post('/bookings', b.token, { customerName: 'متزامن', type: 'flight', amount: 1, ...body });
    expect((await book({ paidAmount: 2 })).status).toBe(400);
    const saved = await Promise.all(Array.from({ length: 10 }, () => book({})));
    const numbers = saved.map((r) => r.json.reference).sort();
    expect(numbers).toEqual(Array.from({ length: 10 }, (_, i) => `B-${year}-${String(i + 2).padStart(4, '0')}`));
  });

  it('refuses the old Arabic codes', async () => {
    for (const over of [{ type: 'طيران' }, { status: 'مؤكد' }, { paymentMethod: 'نقداً' }, { status: 'cancelled' }]) {
      const res = await api.post('/bookings', b.token, { customerName: 'x', type: 'flight', amount: 1, ...over });
      expect(res.status, JSON.stringify(over)).toBe(400);
    }
  });
});
