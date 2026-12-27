/**
 * Roles and branch scope inside one agency (roadmap step 5):
 * staff see and change only their branch, deletes are admin-only,
 * staff without a branch see nothing branch-scoped, and admin-only or
 * platform-only areas stay closed.
 */
import { Api, Session, eventually, startApi } from './support/api.js';

let api: Api;
let admin: Session;
let emp1: Session; // employee, branch 1
let mgr1: Session; // branch manager, branch 1
let emp2: Session; // employee, branch 2
let lost: Session; // employee with no branch
let b1: string;
let b2: string;

const book = (s: Session, extra: object = {}) => api.post('/bookings', s.token, { customerName: 'عميل', type: 'flight', amount: 1000, ...extra });

beforeAll(async () => {
  api = await startApi();
  admin = await api.registerAgency('branches');
  b1 = admin.user.branchId!;
  b2 = await api.addBranch(admin);
  emp1 = await api.addStaff(admin, 'employee', b1);
  mgr1 = await api.addStaff(admin, 'branch_manager', b1);
  emp2 = await api.addStaff(admin, 'employee', b2);
  lost = await api.addStaff(admin, 'employee', null);
});
afterAll(() => api?.stop());

describe('bookings are branch-scoped for staff', () => {
  let k1: string;
  let k2: string;

  beforeAll(async () => {
    const first = await book(emp1, { branchId: b2 });
    k1 = first.json.id;
    k2 = (await book(emp2)).json.id;
    expect(first.json.branchId).toBe(b1); // asked for b2, landed in their own
  });

  it('staff list only their branch, even with ?branchId=all', async () => {
    const list = (await api.get('/bookings?branchId=all', emp1.token)).json.items as Array<{ id: string }>;
    expect(list.map((x) => x.id)).toEqual([k1]);
    for (const path of ['summary', 'stats']) {
      const json = (await api.get(`/bookings/${path}?branchId=all`, emp1.token)).json;
      expect(path === 'summary' ? json.map((x: { id: string }) => x.id) : json.bookedToday, path).toEqual(path === 'summary' ? [k1] : 1);
    }
  });

  it("staff cannot read or edit another branch's booking (404)", async () => {
    expect((await api.get(`/bookings/${k2}`, emp1.token)).status).toBe(404);
    expect((await api.patch(`/bookings/${k2}`, emp1.token, { notes: 'x' })).status).toBe(404);
    // They may receive money for it (money-windows.e2e-spec.ts), never give any back.
    expect((await api.post(`/bookings/${k2}/payments`, emp1.token, { direction: 'refund', amount: 1, method: 'Cash' })).status).toBe(404);
    expect((await api.post(`/bookings/${k2}/cancel`, emp1.token, { refundAmount: 0 })).status).toBe(404);
  });

  it('admins see every branch and can filter one', async () => {
    expect((await api.get('/bookings', admin.token)).json.total).toBe(2);
    expect((await api.get(`/bookings?branchId=${b2}`, admin.token)).json.total).toBe(1);
  });

  it('only admins delete', async () => {
    expect((await api.del(`/bookings/${k1}`, mgr1.token)).status).toBe(403);
    expect((await api.del(`/bookings/${k1}`, emp1.token)).status).toBe(403);
    expect((await api.del(`/bookings/${k2}`, admin.token)).status).toBe(200);
  });
});

describe('finance and customers', () => {
  it("staff cannot edit another branch's finance entry; managers cannot delete", async () => {
    const f2 = (await api.post('/finance', emp2.token, { type: 'income', category: 'other_income', amount: 50, date: '2026-12-13' })).json;
    expect(f2.branchId).toBe(b2);
    expect((await api.patch(`/finance/${f2.id}`, emp1.token, { notes: 'x' })).status).toBe(404);
    expect((await api.post(`/finance/${f2.id}/void`, mgr1.token, { reason: 'خطأ' })).status).toBe(404);
  });

  it('customers are shared by the agency; only admins delete them', async () => {
    const cust = (await api.post('/customers', emp2.token, { name: 'عميل مشترك' })).json;
    expect((await api.get(`/customers/${cust.id}`, emp1.token)).status).toBe(200);
    expect((await api.del(`/customers/${cust.id}`, mgr1.token)).status).toBe(403);
  });
});

describe('staff without a branch', () => {
  it('see no branch-scoped data and cannot take money', async () => {
    expect((await api.get('/bookings', lost.token)).status).toBe(403);
    expect((await api.get('/finance', lost.token)).status).toBe(403);
    expect((await api.post('/shifts/open', lost.token, { startingCash: 0 })).status).toBe(403);
    expect((await api.get('/customers', lost.token)).status).toBe(200);

    const cust = (await api.post('/customers', admin.token, { name: 'معتمر' })).json;
    const pkg = (await api.post('/umrah', admin.token, { name: 'عمرة', status: 'open', capacity: 5, priceQuad: 100 })).json;
    const pay = await api.post(`/umrah/${pkg.id}/bookings`, lost.token, { customerId: cust.id, pilgrims: [{ customerId: cust.id, roomType: 'quad' }], paidAmount: 100 });
    expect(pay.status).toBe(403);
    expect((await api.del(`/umrah/${pkg.id}`, mgr1.token)).status).toBe(403);
  });
});

describe('activity and shifts', () => {
  it('the activity log: admins pick a branch, branch managers read their own, employees need the right', async () => {
    expect((await api.get('/activity', emp1.token)).status).toBe(403);
    /** The branches of the entries someone sees when asking for the second branch. */
    const seenBy = (session: Session) =>
      eventually(async () => {
        const entries = (await api.get(`/activity?branchId=${b2}`, session.token)).json.items as Array<{ branchId: string }>;
        expect(entries).not.toHaveLength(0);
        return [...new Set(entries.map((e) => e.branchId))];
      });
    expect(await seenBy(mgr1)).toEqual([mgr1.user.branchId]);
    expect(await seenBy(admin)).toEqual([b2]);
  });

  it('staff see only the till shifts of their branch', async () => {
    await api.post('/shifts/open', emp2.token, { startingCash: 0 });
    expect((await api.get('/shifts', emp1.token)).json.items).toHaveLength(0);
  });
});

describe('admin-only and platform-only areas', () => {
  it('stay closed to the wrong roles', async () => {
    expect((await api.get('/settings/users', mgr1.token)).status).toBe(403);
    expect((await api.post('/settings/branches', mgr1.token, { name: 'x' })).status).toBe(403);
    expect((await api.get('/settings', emp1.token)).status).toBe(200);
    expect((await api.post('/lookups/airlines', admin.token, { name: 'x', code: 'XX' })).status).toBe(403);
    expect((await api.get('/system-admin/agencies', admin.token)).status).toBe(403);
    expect((await api.get('/system-admin/announcements', emp1.token)).status).toBe(200);
  });

  it('staff cannot make themselves platform admin', async () => {
    const res = await api.post('/settings/users', admin.token, { name: 'x', email: 'x@example.invalid', password: 'longenough', role: 'superadmin' });
    expect(res.status).toBe(400);
  });
});
