/**
 * Till shifts (audit B2, B8): open/close rules and the expected-cash maths.
 */
import { Api, Session, startApi } from './support/api.js';

let api: Api;
let a: Session;

beforeAll(async () => {
  api = await startApi();
  a = await api.registerAgency('shifts');
});
afterAll(() => api?.stop());

const entry = (over: object) => ({ type: 'دخل', category: 'مبيعات طيران', amount: 1, method: 'Cash', date: '2026-12-13', status: 'مؤكد', ...over });

describe('a till shift', () => {
  let shiftId: string;
  let cashInId: string;

  it('needs an opening amount; status is not client-controlled', async () => {
    expect((await api.post('/shifts/open', a.token, {})).status).toBe(400);
    const res = await api.post('/shifts/open', a.token, { startingCash: 10000, status: 'CLOSED' });
    expect(res.status).toBe(201);
    expect(res.json).toMatchObject({ status: 'OPEN', branchId: a.user.branchId });
    shiftId = res.json.id;
  });

  it('cannot be opened twice (409)', async () => {
    expect((await api.post('/shifts/open', a.token, { startingCash: 0 })).status).toBe(409);
  });

  it('collects manual and booking entries while open', async () => {
    const cashIn = await api.post('/finance', a.token, entry({ amount: 45000 }));
    cashInId = cashIn.json.id;
    expect(cashIn.json.shiftId).toBe(shiftId);
    await api.post('/finance', a.token, entry({ type: 'مصروف', category: 'مصاريف تشغيلية', amount: 12000 }));
    await api.post('/finance', a.token, entry({ amount: 5000, method: 'CIB' }));

    const transfer = (await api.post('/bookings', a.token, { customerName: 'عميل', type: 'flight', amount: 20000, paidAmount: 20000, paymentMethod: 'Bank Transfer' })).json;
    await api.post('/bookings', a.token, { customerName: 'عميل', type: 'hotel', amount: 3000, paidAmount: 3000, paymentMethod: 'Cash' });
    const row = (await api.db.query('SELECT method, "shiftId" FROM "FinanceTransaction" WHERE "bookingId" = $1', [transfer.id])).rows[0];
    expect(row).toEqual({ method: 'Bank Transfer', shiftId });

    expect((await api.get('/shifts/current', a.token)).json.financeTransactions).toHaveLength(5);
  });

  it('closes on the counted amount: only cash counts', async () => {
    expect((await api.patch(`/shifts/${shiftId}/close`, a.token, {})).status).toBe(400);
    const res = await api.patch(`/shifts/${shiftId}/close`, a.token, { actualEndingCash: 45000 });
    // 10 000 start + 45 000 + 3 000 cash in - 12 000 cash out (CIB and transfer not counted)
    expect(res.status).toBe(200);
    expect(res.json).toMatchObject({ expectedEndingCash: 46000, discrepancy: -1000, status: 'CLOSED' });
  });

  it('cannot be closed twice, and its entries are locked', async () => {
    expect((await api.patch(`/shifts/${shiftId}/close`, a.token, { actualEndingCash: 0 })).status).toBe(409);
    expect((await api.patch(`/finance/${cashInId}`, a.token, { notes: 'x' })).status).toBe(409);
  });

  it('later entries are not linked; history shows the shift with its user', async () => {
    expect((await api.post('/finance', a.token, entry({ amount: 700 }))).json.shiftId).toBeNull();
    const list = (await api.get('/shifts', a.token)).json;
    expect(list[0].status).toBe('CLOSED');
    expect(list[0].user?.name).toBeTruthy();
  });
});
