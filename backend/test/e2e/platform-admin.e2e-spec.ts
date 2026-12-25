/**
 * Platform administration: activity feed, shared lookups, and agency
 * management (plan, subscription, status, delete).
 */
import { randomUUID } from 'node:crypto';
import { Api, Session, eventually, startApi, uniqueTag } from './support/api.js';

let api: Api;
let a: Session;
let b: Session;
let platform: Session; // a second user of agency A, promoted in the DB

beforeAll(async () => {
  api = await startApi();
  a = await api.registerAgency('admin-a');
  b = await api.registerAgency('admin-b');
  platform = await api.addStaff(a, 'admin', a.user.branchId);
  await api.makePlatformAdmin(platform);
});
afterAll(() => api?.stop());

describe('activity feed', () => {
  it('is written by the server only', async () => {
    expect((await api.post('/activity', a.token, { action: 'حذف', details: 'مزور' })).status).toBe(404);
    await api.post('/finance', a.token, { type: 'income', category: 'other_income', amount: 10, date: '2026-12-13' });
    await eventually(async () => {
      const feed = (await api.get('/activity', a.token)).json.items as Array<{ action: string }>;
      expect(feed.map((e) => e.action)).toContain('إضافة مالية');
    });
  });
});

describe('lookups', () => {
  it('platform admins manage them; agencies only read', async () => {
    expect((await api.post('/lookups/airlines', a.token, { name: 'x', code: 'XX' })).status).toBe(403);
    expect((await api.get('/lookups/airports', a.token)).status).toBe(200);

    const hotel = await api.post('/lookups/hotels', platform.token, { name: `e2e-hotel-${uniqueTag()}`, city: 'مكة', stars: 4 });
    expect(hotel.status).toBe(201);
    const airport = await api.post('/lookups/airports', platform.token, { name: `e2e-airport-${uniqueTag()}`, code: 'tun', city: 'تونس', country: 'تونس' });
    expect(airport.status).toBe(201);
    expect(airport.json.code).toBe('TUN');
    expect((await api.post('/lookups/airlines', platform.token, { name: 'x', code: 'A' })).status).toBe(400);

    expect((await api.del(`/lookups/hotels/${randomUUID()}`, platform.token)).status).toBe(404);
    expect((await api.del(`/lookups/hotels/${hotel.json.id}`, platform.token)).status).toBe(200);
    expect((await api.del(`/lookups/airports/${airport.json.id}`, platform.token)).status).toBe(200);
  });
});

describe('agency management', () => {
  const B = () => b.user.agencyId;

  it('lists agencies without password hashes', async () => {
    const list = await api.get('/system-admin/agencies', platform.token);
    expect(list.status).toBe(200);
    expect(list.json.some((x: { id: string }) => x.id === B())).toBe(true);
    expect(JSON.stringify(list.json)).not.toMatch(/password/i);
  });

  it('changes plan and subscription with validation', async () => {
    expect((await api.patch(`/system-admin/agencies/${B()}/plan`, platform.token, { plan: 'gold' })).status).toBe(400);
    expect((await api.patch(`/system-admin/agencies/${B()}/plan`, platform.token, { plan: 'pro' })).json.plan).toBe('pro');
    expect((await api.patch(`/system-admin/agencies/${B()}/subscription`, platform.token, { subscriptionEnd: 'next year' })).status).toBe(400);
    const sub = await api.patch(`/system-admin/agencies/${B()}/subscription`, platform.token, { subscriptionEnd: '2027-06-30' });
    expect(sub.json.subscriptionEnd).toMatch(/^2027-06-30/);
    expect((await api.patch(`/system-admin/agencies/${B()}/subscription`, platform.token, { subscriptionEnd: null })).json.subscriptionEnd).toBeNull();
    expect((await api.patch(`/system-admin/agencies/${randomUUID()}/plan`, platform.token, { plan: 'pro' })).status).toBe(404);
  });

  it('suspends other agencies but never its own', async () => {
    expect((await api.patch(`/system-admin/agencies/${a.user.agencyId}/status`, platform.token, { isActive: false })).status).toBe(400);
    expect((await api.patch(`/system-admin/agencies/${B()}/status`, platform.token, { isActive: 'no' })).status).toBe(400);
    expect((await api.patch(`/system-admin/agencies/${B()}/status`, platform.token, { isActive: false })).json.isActive).toBe(false);
    expect((await api.patch(`/system-admin/agencies/${B()}/status`, platform.token, { isActive: true })).json.isActive).toBe(true);
  });

  it('refuses to delete an agency with invoices, without deleting anything', async () => {
    expect((await api.del(`/system-admin/agencies/${a.user.agencyId}`, platform.token)).status).toBe(400);
    await api.post('/customers', b.token, { name: 'عميل' });
    await api.post('/bookings', b.token, { customerName: 'عميل', type: 'flight', amount: 100 });
    const invoice = `e2e-${uniqueTag()}`;
    await api.db.query(
      `INSERT INTO "SubscriptionInvoice" (id, "agencyId", amount, "planName", status, "dueDate", "createdAt", "updatedAt")
       VALUES ($1, $2, 1000, 'pro', 'PENDING', now(), now(), now())`,
      [invoice, B()],
    );
    expect((await api.del(`/system-admin/agencies/${B()}`, platform.token)).status).toBe(409);
    expect((await api.db.query('SELECT 1 FROM "User" WHERE "agencyId" = $1', [B()])).rowCount).toBe(1);
    await api.db.query('DELETE FROM "SubscriptionInvoice" WHERE id = $1', [invoice]);
  });

  it('an agency that recorded money can be suspended, not deleted', async () => {
    const c = await api.registerAgency('admin-c');
    await api.post('/finance', c.token, { type: 'income', category: 'other_income', amount: 10, date: '2026-12-13' });
    const agencies = (await api.get('/system-admin/agencies', platform.token)).json as Array<{ id: string; _count: object }>;
    expect(agencies.find((agency) => agency.id === c.user.agencyId)!._count).toMatchObject({ financeTransactions: 1 });
    const refused = await api.del(`/system-admin/agencies/${c.user.agencyId}`, platform.token);
    expect(refused.status).toBe(409);
    expect(refused.json.message).toContain('أوقفها');
    expect((await api.patch(`/system-admin/agencies/${c.user.agencyId}/status`, platform.token, { isActive: false })).json.isActive).toBe(false);
  });

  it('deletes one that never did with all its data, Umrah bookings included', async () => {
    // Customers on a booking cannot be deleted one by one, but must not block this (deferred keys).
    const x = (await api.post('/customers', b.token, { name: 'معتمر' })).json.id;
    const pkg = (await api.post('/umrah', b.token, { name: 'عمرة', status: 'open', priceQuad: 10 })).json.id;
    const booked = await api.post(`/umrah/${pkg}/bookings`, b.token, { customerId: x, pilgrims: [{ customerId: x, roomType: 'quad' }] });
    expect(booked.status).toBe(201);
    expect((await api.del(`/system-admin/agencies/${B()}`, platform.token)).status).toBe(200);
    const left = (await api.db.query(
      `SELECT (SELECT count(*) FROM "Agency" WHERE id = $1)::int a, (SELECT count(*) FROM "UmrahBooking" WHERE "agencyId" = $1)::int u`,
      [B()],
    )).rows[0];
    expect(left).toEqual({ a: 0, u: 0 });
    expect((await api.del(`/system-admin/agencies/${B()}`, platform.token)).status).toBe(404);
  });
});
