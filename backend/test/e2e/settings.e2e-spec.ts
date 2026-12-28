/**
 * Settings (roadmap step 14): agency details, closing branches, staff
 * accounts, changing one's own password and the activity log.
 */
import { Api, PASSWORD, refreshCookieOf, Session, eventually, startApi, uniqueTag } from './support/api.js';

let api: Api;
let admin: Session;
let main: string;

beforeAll(async () => {
  api = await startApi();
  admin = await api.registerAgency('settings');
  main = admin.user.branchId!;
});
afterAll(() => api?.stop());

const activity = async (query = '') => (await api.get(`/activity${query}`, admin.token)).json;
const branchRow = async (id: string) => (await api.get('/settings/branches', admin.token)).json.find((b: { id: string }) => b.id === id);

describe('agency details', () => {
  const RIB = '00799999001234567890';

  it('stores every field of the form; staff can read them for printing', async () => {
    const details = {
      email: 'contact@example.invalid', bankName: 'بنك الاختبار', rib: '007 99999 0012345678 90', whatsapp: '+213 555 00 00 00',
      facebookUrl: 'https://facebook.com/agency', instagramUrl: 'https://instagram.com/agency', workingHours: 'الأحد - الخميس',
      bookingTerms: 'السطر الأول\nالسطر الثاني', cancellationPolicy: 'لا استرجاع', rc: '16/00-123', nif: '0001', nis: '0002', nai: '0003',
    };
    const saved = await api.patch('/settings', admin.token, details);
    expect(saved.status).toBe(200);
    expect(saved.json).toMatchObject({ ...details, rib: RIB });

    // No target until the agency writes one, and it can be taken away again.
    expect(saved.json.monthlyTarget).toBe(0);
    expect((await api.patch('/settings', admin.token, { monthlyTarget: '750000.5' })).json.monthlyTarget).toBe(750000.5);
    expect((await api.patch('/settings', admin.token, { monthlyTarget: '0' })).json.monthlyTarget).toBe(0);

    const emp = await api.addStaff(admin, 'employee', main);
    expect((await api.get('/settings', emp.token)).json).toMatchObject({ rib: RIB, bookingTerms: details.bookingTerms });
    expect((await api.patch('/settings', emp.token, { phone: '0555000000' })).status).toBe(403);
  });

  it('refuses a malformed account number, link or email, and clears with ""', async () => {
    for (const bad of [{ rib: '123' }, { rib: `${RIB}1` }, { facebookUrl: 'facebook.com/x' }, { instagramUrl: 'javascript:alert(1)' }, { email: 'x' }]) {
      expect((await api.patch('/settings', admin.token, bad)).status, JSON.stringify(bad)).toBe(400);
    }
    const cleared = (await api.patch('/settings', admin.token, { rib: '', email: '' })).json;
    expect(cleared).toMatchObject({ rib: null, email: null, bankName: 'بنك الاختبار' });
    await expect(api.db.query(`UPDATE "AgencySettings" SET rib = '12' WHERE "agencyId" = $1`, [admin.user.agencyId])).rejects.toThrow(/rib_check/);
  });

  it('licence and insurance (phase 1, piece 5): stored, days as YYYY-MM-DD, logged, guarded', async () => {
    const licence = {
      licenceNumber: '123/2019', licenceCategory: 'A', licenceExpiry: '2027-02-15',
      insuranceCompany: 'CAAR', insurancePolicy: 'RC-2026-889', insuranceExpiry: '2027-06-30',
    };
    expect((await api.patch('/settings', admin.token, licence)).json).toMatchObject(licence);
    expect((await api.get('/settings', admin.token)).json).toMatchObject(licence);
    await eventually(async () => expect((await activity()).items[0].details).toContain('رقم الرخصة'));

    for (const bad of [{ licenceCategory: 'C' }, { licenceExpiry: '2027-02-30' }, { insuranceExpiry: '15/02/2027' }, { licenceNumber: 'x'.repeat(51) }]) {
      expect((await api.patch('/settings', admin.token, bad)).status, JSON.stringify(bad)).toBe(400);
    }
    expect((await api.patch('/settings', admin.token, { licenceCategory: '', insuranceExpiry: '' })).json).toMatchObject({
      licenceCategory: null, insuranceExpiry: null, licenceNumber: licence.licenceNumber,
    });
    await expect(api.db.query(`UPDATE "AgencySettings" SET "licenceCategory" = 'C' WHERE "agencyId" = $1`, [admin.user.agencyId])).rejects.toThrow(
      /licenceCategory_check/,
    );
  });

  it('logs which details changed, not unchanged ones', async () => {
    await api.patch('/settings', admin.token, { rib: RIB, bankName: 'بنك الاختبار', monthlyTarget: 0 });
    await eventually(async () => expect((await activity()).items[0].details).toBe('رقم الحساب البنكي'));
  });
});

describe('branches', () => {
  it('an unused branch is deleted; a used one is closed and keeps its records', async () => {
    const unused = await api.addBranch(admin, 'فرع فارغ');
    expect(await branchRow(unused)).toMatchObject({ inUse: false, activeStaff: 0, closedAt: null });
    expect((await api.del(`/settings/branches/${unused}`, admin.token)).status).toBe(200);

    const used = await api.addBranch(admin, 'فرع وهران');
    const emp = await api.addStaff(admin, 'employee', used);
    const booking = (await api.post('/bookings', emp.token, { customerName: 'عميل', type: 'flight', amount: 1000 })).json;
    expect(await branchRow(used)).toMatchObject({ inUse: true, activeStaff: 1 });

    // Its staff must be moved first.
    expect((await api.post(`/settings/branches/${used}/close`, admin.token)).status).toBe(409);
    expect((await api.del(`/settings/branches/${used}`, admin.token)).status).toBe(409);
    expect((await api.patch(`/settings/users/${emp.user.id}`, admin.token, { branchId: main })).status).toBe(200);

    // It has history, so it cannot be deleted even without staff.
    expect((await api.del(`/settings/branches/${used}`, admin.token)).json.message).toContain('أغلقه');

    // Nor closed while a till is open in it.
    const shift = (await api.post('/shifts/open', admin.token, { startingCash: 0, branchId: used })).json;
    expect((await api.post(`/settings/branches/${used}/close`, admin.token)).json.message).toContain('صندوق');
    expect((await api.patch(`/shifts/${shift.id}/close`, admin.token, { actualEndingCash: 0 })).status).toBe(200);

    const closed = await api.post(`/settings/branches/${used}/close`, admin.token);
    expect(closed.status).toBe(200);
    expect(closed.json.closedAt).toBeTruthy();
    expect((await api.get(`/bookings/${booking.id}`, admin.token)).json.branchId).toBe(used);

    // Nothing new in it: work, till or staff.
    const entry = { type: 'income', category: 'other_income', amount: 10, date: '2026-12-01', branchId: used };
    expect((await api.post('/bookings', admin.token, { customerName: 'عميل', type: 'flight', amount: 1, branchId: used })).status).toBe(409);
    expect((await api.post('/finance', admin.token, entry)).status).toBe(409);
    expect((await api.post('/shifts/open', admin.token, { startingCash: 0, branchId: used })).status).toBe(409);
    expect((await api.patch(`/settings/users/${emp.user.id}`, admin.token, { branchId: used })).status).toBe(409);

    expect((await api.post(`/settings/branches/${used}/reopen`, admin.token)).json.closedAt).toBeNull();
    expect((await api.post('/finance', admin.token, entry)).status).toBe(201);
  });

  it('the main branch stays open, in the API and in the database', async () => {
    expect((await api.post(`/settings/branches/${main}/close`, admin.token)).status).toBe(409);
    await expect(api.db.query(`UPDATE "Branch" SET "closedAt" = now() WHERE id = $1`, [main])).rejects.toThrow(/main_open_check/);
  });

  it('refuses a name already in use', async () => {
    const id = await api.addBranch(admin, 'فرع سطيف');
    expect((await api.post('/settings/branches', admin.token, { name: ' فرع سطيف ' })).status).toBe(409);
    expect((await api.patch(`/settings/branches/${id}`, admin.token, { name: 'فرع سطيف', phone: '036000000' })).status).toBe(200);
  });

  it("another agency cannot close or reopen it", async () => {
    const other = await api.registerAgency('other');
    const id = await api.addBranch(admin, 'فرع بجاية');
    expect((await api.post(`/settings/branches/${id}/close`, other.token)).status).toBe(404);
    expect((await api.post(`/settings/branches/${id}/reopen`, other.token)).status).toBe(404);
  });
});

describe('staff accounts', () => {
  it('former staff stay listed and can come back with their password', async () => {
    const emp = await api.addStaff(admin, 'employee', main);
    expect((await api.del(`/settings/users/${emp.user.id}`, admin.token)).json.isActive).toBe(false);
    const listed = (await api.get('/settings/users', admin.token)).json.find((u: { id: string }) => u.id === emp.user.id);
    expect(listed.isActive).toBe(false);
    expect(JSON.stringify(listed)).not.toMatch(/password/i);

    // Neither edited nor deactivated twice while inactive; the email points to the old account.
    expect((await api.patch(`/settings/users/${emp.user.id}`, admin.token, { name: 'آخر' })).status).toBe(409);
    expect((await api.del(`/settings/users/${emp.user.id}`, admin.token)).status).toBe(409);
    const again = await api.post('/settings/users', admin.token, { name: 'موظف', email: emp.user.email, password: PASSWORD, branchId: main });
    expect(again.status).toBe(409);
    expect(again.json.message).toContain('السابقين');

    expect((await api.post(`/settings/users/${emp.user.id}/reactivate`, admin.token)).json.isActive).toBe(true);
    expect((await api.login(emp.user.email)).status).toBe(200);
    expect((await api.post(`/settings/users/${emp.user.id}/reactivate`, admin.token)).status).toBe(409);
  });

  it('coming back to a closed branch needs another branch', async () => {
    const branch = await api.addBranch(admin, 'فرع مؤقت');
    const emp = await api.addStaff(admin, 'employee', branch);
    await api.del(`/settings/users/${emp.user.id}`, admin.token);
    expect((await api.post(`/settings/branches/${branch}/close`, admin.token)).status).toBe(200);
    expect((await api.post(`/settings/users/${emp.user.id}/reactivate`, admin.token)).status).toBe(409);
    expect((await api.post(`/settings/users/${emp.user.id}/reactivate`, admin.token, { branchId: main })).json.branchId).toBe(main);
  });

  it('admins cannot demote, deactivate or reset themselves, but can another admin', async () => {
    const me = `/settings/users/${admin.user.id}`;
    expect((await api.patch(me, admin.token, { role: 'employee' })).status).toBe(409);
    expect((await api.patch(me, admin.token, { password: 'another-password' })).status).toBe(409);
    expect((await api.del(me, admin.token)).status).toBe(409);
    // The form sends every field back: unchanged ones are fine.
    expect((await api.patch(me, admin.token, { name: 'المدير', role: 'admin', password: '', branchId: main })).status).toBe(200);

    const second = await api.addStaff(admin, 'admin', main);
    expect((await api.del(`/settings/users/${second.user.id}`, admin.token)).status).toBe(200);
  });

  it('other agencies and staff are refused', async () => {
    const emp = await api.addStaff(admin, 'employee', main);
    const other = await api.registerAgency('outsider');
    expect((await api.post(`/settings/users/${emp.user.id}/reactivate`, other.token)).status).toBe(404);
    expect((await api.post(`/settings/users/${emp.user.id}/reactivate`, emp.token)).status).toBe(403);
  });
});

describe('POST /auth/password', () => {
  const NEW = 'a-new-password';

  /** Like the browser: the access token and the refresh cookie. */
  const change = (token: string, cookie: string | null, body: object) =>
    fetch(`${api.base}/auth/password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...(cookie ? { Cookie: `elnouzalaa_rt=${cookie}` } : {}) },
      body: JSON.stringify(body),
    });

  it('needs the current password, keeps this device and signs the others out', async () => {
    const emp = await api.addStaff(admin, 'employee', main);
    const here = refreshCookieOf((await api.login(emp.user.email)).headers.get('set-cookie'))!;
    const elsewhere = refreshCookieOf((await api.login(emp.user.email)).headers.get('set-cookie'))!;

    // 400, not 401: the frontend takes a 401 as an ended session.
    expect((await change(emp.token, here, { currentPassword: 'wrong-one', newPassword: NEW })).status).toBe(400);
    expect((await change(emp.token, here, { currentPassword: PASSWORD, newPassword: 'short' })).status).toBe(400);
    expect((await change(emp.token, here, { currentPassword: PASSWORD, newPassword: PASSWORD })).status).toBe(400);

    expect((await change(emp.token, here, { currentPassword: PASSWORD, newPassword: NEW })).status).toBe(204);
    expect((await api.cookieCall('/auth/refresh', here)).status).toBe(200);
    expect((await api.cookieCall('/auth/refresh', elsewhere)).status).toBe(401);
    expect((await api.login(emp.user.email)).status).toBe(401);
    expect((await api.login(emp.user.email, NEW)).status).toBe(200);
  });

  it("another user's cookie does not save their session from ending", async () => {
    const emp = await api.addStaff(admin, 'employee', main);
    const mine = refreshCookieOf((await api.login(emp.user.email)).headers.get('set-cookie'))!;
    const adminCookie = refreshCookieOf((await api.login(admin.user.email)).headers.get('set-cookie'))!;
    expect((await change(emp.token, adminCookie, { currentPassword: PASSWORD, newPassword: NEW })).status).toBe(204);
    expect((await api.cookieCall('/auth/refresh', mine)).status).toBe(401);
    expect((await api.cookieCall('/auth/refresh', adminCookie)).status).toBe(200);
  });

  it('needs a sign-in and limits guessing per account', async () => {
    expect((await api.post('/auth/password', null, { currentPassword: 'x', newPassword: NEW })).status).toBe(401);
    const emp = await api.addStaff(admin, 'employee', main);
    const colleague = await api.addStaff(admin, 'employee', main);
    const tries = [];
    for (let i = 0; i < 11; i++) tries.push((await change(emp.token, null, { currentPassword: `guess-${i}`, newPassword: NEW })).status);
    expect(tries.slice(0, 10).every((s) => s === 400)).toBe(true);
    expect(tries[10]).toBe(429);
    // Same office, another account: not blocked.
    expect((await change(colleague.token, null, { currentPassword: 'guess', newPassword: NEW })).status).toBe(400);
  });
});

describe('activity log', () => {
  it('is paged, searched and filtered by person and day', async () => {
    const tag = uniqueTag();
    const emp = await api.addStaff(admin, 'employee', main);
    for (const n of [1, 2, 3]) await api.post('/bookings', emp.token, { customerName: `${tag} ${n}`, type: 'flight', amount: 1 });
    await eventually(async () => expect((await activity(`?search=${tag}`)).total).toBe(3));

    const first = await activity(`?userId=${emp.user.id}&pageSize=2`);
    expect(first).toMatchObject({ total: 3, page: 1, pageSize: 2 });
    const second = await activity(`?userId=${emp.user.id}&pageSize=2&page=2`);
    expect(new Set([...first.items, ...second.items].map((e: { id: string }) => e.id)).size).toBe(3);

    expect((await activity(`?search=${tag}&to=2020-01-01`)).total).toBe(0);
    expect((await activity(`?search=${tag}&from=2020-01-01`)).total).toBe(3);
    expect((await api.get('/activity?from=2026-02-31', admin.token)).status).toBe(400);
  });

  it('records staff, branch and password changes', async () => {
    const actions = new Set((await activity('?pageSize=100')).items.map((e: { action: string }) => e.action));
    for (const action of ['إضافة موظف', 'تعديل موظف', 'تعطيل موظف', 'إعادة تفعيل موظف', 'إضافة فرع', 'إغلاق فرع', 'إعادة فتح فرع', 'حذف فرع', 'تغيير كلمة المرور', 'تعديل بيانات الوكالة']) {
      expect(actions, action).toContain(action);
    }
  });
});
