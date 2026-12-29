/**
 * Create / update / delete contracts of customers, bookings and manual
 * finance entries, with the exact payloads the current pages send
 * (audit B6, B7, Q6, Q7). Cross-agency access is in tenant-isolation.
 */
import { Api, businessToday, Session, startApi } from './support/api.js';

let api: Api;
let a: Session;
let b: Session;

beforeAll(async () => {
  api = await startApi();
  a = await api.registerAgency('records');
  b = await api.registerAgency('other');
});
afterAll(() => api?.stop());

describe('customers', () => {
  // What the customers page sends today, including fields the API ignores.
  const pagePayload = {
    firstName: 'محمد', lastName: 'بن علي', firstNameLatin: 'Mohamed', lastNameLatin: 'Benali',
    phone: '0555 12 34 56', whatsapp: '', email: '', type: 'Regular', gender: 'male', address: '', wilaya: 'وهران',
    bloodType: '', passport: '', passportIssue: '', passportExpiry: '', nationality: 'جزائري', dateOfBirth: '1980-05-17',
    placeOfBirth: '', nin: '', mahramName: '', mahramRelation: '', healthIssues: '', notes: '', tags: ['حج'],
    passportImageName: '', personalPhotoName: '', personalPhotoData: '', passportImageData: '',
    followUps: [{ id: '1', text: 'اتصال', date: new Date().toISOString(), isDone: false }],
    name: 'محمد بن علي', nameLatin: 'Mohamed Benali', agencyId: 'steal-me', joined: '2000-01-01',
  };
  let id: string;

  it("creates from the page's payload: agency from the token, blanks -> null", async () => {
    const res = await api.post('/customers', a.token, pagePayload);
    expect(res.status).toBe(201);
    id = res.json.id;
    expect(res.json.agencyId).toBe(a.user.agencyId);
    expect(res.json.whatsapp).toBeNull();
    expect(res.json.joined.startsWith('2000')).toBe(false);
  });

  it('updates partially and returns the record', async () => {
    const res = await api.patch(`/customers/${id}`, a.token, { notes: 'ملاحظة' });
    expect(res.status).toBe(200);
    expect(res.json).toMatchObject({ notes: 'ملاحظة', phone: '0555 12 34 56' });
    expect(res.json.followUps).toHaveLength(1);
  });

  it('refuses invalid values with an Arabic message', async () => {
    const res = await api.patch(`/customers/${id}`, a.token, { email: 'nope', dateOfBirth: '17/05/1980' });
    expect(res.status).toBe(400);
    expect(String(res.json.message)).toMatch(/[؀-ۿ]/);
  });

  it('deletes, then 404', async () => {
    expect((await api.del(`/customers/${id}`, a.token)).status).toBe(200);
    expect((await api.get(`/customers/${id}`, a.token)).status).toBe(404);
    expect((await api.del(`/customers/${id}`, a.token)).status).toBe(404);
  });
});

describe('bookings', () => {
  let customerId: string;
  let modal: Record<string, unknown>;
  let id: string;

  beforeAll(async () => {
    customerId = (await api.post('/customers', a.token, { name: 'عميل أ' })).json.id;
    // A full booking form, plus fields the API must ignore.
    modal = {
      customerId, customerName: 'عميل أ', phone: '0661 22 33 44', type: 'flight',
      destination: 'إسطنبول', provider: 'Air Algérie', date: '2027-01-10', returnDate: '2027-01-20', pnr: 'X7Y8Z9',
      cost: 42000, amount: 55000, paidAmount: 55000, paymentStatus: 'unpaid', paymentMethod: 'Cash',
      passengers: '', attachments: '', notes: '', id: 'B-12345', reference: 'B-1999-0001', status: 'confirmed',
    };
  });

  it('creates with a server reference in the caller agency and branch', async () => {
    const res = await api.post('/bookings', a.token, modal);
    expect(res.status).toBe(201);
    id = res.json.id;
    expect(id).not.toBe('B-12345');
    expect(res.json.reference).toBe(`B-${businessToday().slice(0, 4)}-0001`);
    // Worked out from the amounts, whatever the client claims.
    expect(res.json.paymentStatus).toBe('paid');
    expect(res.json.createdBy).toEqual({ id: a.user.id, name: a.user.name });
    expect(res.json).toMatchObject({ agencyId: a.user.agencyId, branchId: a.user.branchId, amount: 55000 });
  });

  it.each([
    ['paid more than the price', { paidAmount: 60000 }],
    ['return before departure', { returnDate: '2027-01-01' }],
  ])('refuses %s (400)', async (_label, over) => {
    expect((await api.post('/bookings', a.token, { ...modal, ...over })).status).toBe(400);
  });

  it('accepts the whole booking back on a status change, ignoring agency and branch', async () => {
    const current = (await api.get(`/bookings/${id}`, a.token)).json;
    const res = await api.patch(`/bookings/${id}`, a.token, { ...current, status: 'pending', branchId: b.user.branchId, agencyId: b.user.agencyId });
    expect(res.status).toBe(200);
    expect(res.json).toMatchObject({ status: 'pending', branchId: a.user.branchId, agencyId: a.user.agencyId });
  });

  it('refuses a price below what was already paid', async () => {
    expect((await api.patch(`/bookings/${id}`, a.token, { amount: 50000 })).status).toBe(400);
  });

  it('deletes one nobody paid, then 404', async () => {
    const mistake = (await api.post('/bookings', a.token, { ...modal, paidAmount: 0 })).json;
    expect(mistake.everPaid).toBe(false);
    expect((await api.del(`/bookings/${mistake.id}`, a.token)).status).toBe(200);
    expect((await api.get(`/bookings/${mistake.id}`, a.token)).status).toBe(404);
  });
});

describe('manual finance entries', () => {
  const page = { type: 'income', category: 'flight_sales', amount: 45000, method: 'BaridiMob', date: '2026-12-12', notes: 'تذكرة', status: 'confirmed', id: 'TRX-EVIL', createdById: 'x', shiftId: 'y' };
  let id: string;

  it('creates with server id, no client-chosen shift, agency and branch from the token', async () => {
    const res = await api.post('/finance', a.token, page);
    expect(res.status).toBe(201);
    id = res.json.id;
    expect(id).not.toBe('TRX-EVIL');
    expect(res.json).toMatchObject({ shiftId: null, agencyId: a.user.agencyId, branchId: a.user.branchId, source: 'manual' });
  });

  it('refuses an unknown type and a zero amount', async () => {
    const res = await api.post('/finance', a.token, { ...page, type: 'مدخول', amount: 0 });
    expect(res.status).toBe(400);
  });

  it('corrects the description but never the money', async () => {
    const res = await api.patch(`/finance/${id}`, a.token, { notes: 'تصحيح', amount: 1, status: 'pending', agencyId: b.user.agencyId });
    expect(res.status).toBe(200);
    expect(res.json).toMatchObject({ notes: 'تصحيح', amount: 45000, status: 'confirmed', agencyId: a.user.agencyId });
  });

  it('locks entries of a closed till shift (409)', async () => {
    const shift = (await api.post('/shifts/open', a.token, { startingCash: 0 })).json;
    const inShift = (await api.post('/finance', a.token, page)).json;
    expect(inShift.shiftId).toBe(shift.id);
    await api.patch(`/shifts/${shift.id}/close`, a.token, { actualEndingCash: 0 });
    expect((await api.patch(`/finance/${inShift.id}`, a.token, { notes: 'x' })).status).toBe(409);
    expect((await api.post(`/finance/${inShift.id}/void`, a.token, { reason: 'خطأ في المبلغ' })).status).toBe(409);
  });

  it('has no delete; voiding needs a reason and keeps the entry', async () => {
    expect((await api.del(`/finance/${id}`, a.token)).status).toBe(404);
    expect((await api.post(`/finance/${id}/void`, a.token, { reason: ' ' })).status).toBe(400);
    expect((await api.post(`/finance/${id}/void`, a.token, { reason: 'مكررة' })).status).toBe(200);
    expect((await api.get(`/finance/${id}`, a.token)).json).toMatchObject({ status: 'voided', statusNote: 'مكررة', countedOn: null });
  });
});

describe('settings deletes return records and real errors', () => {
  it('refuses the main branch (409) and unknown ids (404); returns a deleted branch', async () => {
    expect((await api.del(`/settings/branches/${a.user.branchId}`, a.token)).status).toBe(409);
    expect((await api.del('/settings/branches/00000000-0000-4000-8000-000000000000', a.token)).status).toBe(404);
    const branch = await api.addBranch(a, 'فرع للحذف');
    const res = await api.del(`/settings/branches/${branch}`, a.token);
    expect(res.status).toBe(200);
    expect(res.json.id).toBe(branch);
  });

  it('returns a deactivated user without the password', async () => {
    const emp = await api.addStaff(a, 'employee', a.user.branchId);
    const res = await api.del(`/settings/users/${emp.user.id}`, a.token);
    expect(res.status).toBe(200);
    expect(res.json.isActive).toBe(false);
    expect(res.json).not.toHaveProperty('password');
  });
});
