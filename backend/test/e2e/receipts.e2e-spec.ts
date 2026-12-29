/**
 * The receipt sent back with a payment (interface audit, piece 3, step B;
 * docs/MONEY_WINDOWS.md, part 3): the page prints it at once, without looking
 * for the entry in the journal.
 */
import { Api, Session, startApi } from './support/api.js';

let api: Api;
let admin: Session;
let b1: string;
let b2: string;
let emp: Session; // employee, branch 1
let emp2: Session; // employee, branch 2

beforeAll(async () => {
  api = await startApi();
  admin = await api.registerAgency('receipts');
  b1 = admin.user.branchId!;
  b2 = await api.addBranch(admin);
  emp = await api.addStaff(admin, 'employee', b1);
  emp2 = await api.addStaff(admin, 'employee', b2);
}, 60_000);
afterAll(() => api?.stop());

const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const sent = async (path: string, who: Session, body: object) => {
  const res = await api.post(path, who.token, body);
  expect([200, 201], JSON.stringify(res.json)).toContain(res.status);
  return res.json;
};
const book = (over: object = {}) => sent('/bookings', emp, { customerName: 'سمير حداد', phone: '0550112233', type: 'flight', amount: 10000, ...over });
const pay = (who: Session, path: string, amount: number, over: object = {}) =>
  sent(`${path}/payments`, who, { direction: 'payment', amount, method: 'Cash', ...over });

describe('the receipt of a payment', () => {
  it('comes with a new booking paid in part, and is null without a payment', async () => {
    const paid = await book({ paidAmount: 4000, paymentMethod: 'Cheque' });
    expect(paid).toMatchObject({
      paidAmount: 4000,
      receipt: {
        reference: expect.stringMatching(/^F-/), type: 'income', status: 'pending', amount: 4000, method: 'Cheque', ref: paid.reference,
        bookingId: paid.id, umrahBookingId: null, booking: { customerName: 'سمير حداد' }, createdBy: { id: emp.user.id }, branch: { id: b1 },
      },
    });
    expect((await book()).receipt).toBeNull();
  });

  it('a booking without a number gives the one of the customer file', async () => {
    const file = await sent('/customers', emp, { name: 'ليلى عمراني', phone: '0661998877' });
    const b = await book({ customerId: file.id, customerName: file.name, phone: '' });
    expect(b).toMatchObject({ phone: null, customerPhone: '0661998877' });
    expect((await book()).customerPhone).toBeNull();
  });

  it('comes with a payment and with money given back: the entry the journal holds', async () => {
    const b = await book();
    const { receipt } = await pay(emp, `/bookings/${b.id}`, 3000);
    const back = (await pay(admin, `/bookings/${b.id}`, 1000, { direction: 'refund' })).receipt;
    expect(receipt).toMatchObject({ type: 'income', amount: 3000, status: 'confirmed' });
    expect(back).toMatchObject({ type: 'expense', category: 'refunds', amount: 1000 });
    const { entries } = (await api.get(`/finance/payments/${b.id}`, admin.token)).json;
    expect(entries.map((e: { id: string }) => e.id)).toEqual([back.id, receipt.id]);
    const { mayVoid, ...line } = entries[1];
    expect(mayVoid).toBe(true);
    expect(receipt).toEqual(line);
  });

  it('comes to the branch that took the money for another one, without the details of the booking', async () => {
    const b = await book({ notes: 'سري' });
    const answer = await pay(emp2, `/bookings/${b.id}`, 2000);
    expect(answer.notes).toBeUndefined();
    expect(answer.receipt).toMatchObject({ amount: 2000, branch: { id: b2 }, booking: { customerName: 'سمير حداد', branch: { id: b1 } } });
  });

  it('comes with an Umrah booking and its next payments', async () => {
    const id = (await sent('/customers', emp, { name: 'سمير حداد', phone: '0550112233' })).id;
    const pkg = (await sent('/umrah', admin, {
      name: 'عمرة', status: 'open', departure: inDays(100), returnDate: inDays(114), capacity: 50, priceQuad: 150000,
    })).id;
    const booking = await sent(`/umrah/${pkg}/bookings`, emp, {
      customerId: id, pilgrims: [{ customerId: id, roomType: 'quad' }], paidAmount: 50000, paymentMethod: 'Cash',
    });
    expect(booking).toMatchObject({ customer: { phone: '0550112233' }, receipt: { amount: 50000, umrahBookingId: booking.id, umrahBooking: { packageId: pkg } } });
    expect((await pay(emp, `/umrah/bookings/${booking.id}`, 20000)).receipt).toMatchObject({ amount: 20000, ref: booking.reference });
  });

  it('is the same one when the same payment is sent twice', async () => {
    const b = await book();
    const key = { 'Idempotency-Key': crypto.randomUUID() };
    const send = async () => {
      const res = await fetch(`${api.base}/bookings/${b.id}/payments`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${emp.token}`, 'Content-Type': 'application/json', ...key },
        body: JSON.stringify({ direction: 'payment', amount: 500, method: 'Cash' }),
      });
      return ((await res.json()) as { receipt: { id: string } }).receipt.id;
    };
    const first = await send();
    expect(await send()).toBe(first);
  });
});
