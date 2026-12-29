/**
 * Protected history (phase 1, piece 1): the database itself refuses to delete
 * or rewrite the money journal, and new prices, costs and descriptions are
 * recorded in the activity log with the old value, in both languages.
 */
import { Api, Session, eventually, startApi } from './support/api.js';

let api: Api;
let a: Session;

beforeAll(async () => {
  api = await startApi();
  a = await api.registerAgency('permanent');
});
afterAll(() => api?.stop());

describe('the database protects the money journal', () => {
  const entryOf = async (body: object = {}) =>
    (await api.post('/finance', a.token, { type: 'income', category: 'other_income', amount: 500, date: '2026-12-13', ...body })).json as { id: string };
  const set = (id: string, change: string) => api.db.query(`UPDATE "FinanceTransaction" SET ${change} WHERE id = $1`, [id]);

  it('no entry can be deleted', async () => {
    const { id } = await entryOf();
    await expect(api.db.query('DELETE FROM "FinanceTransaction" WHERE id = $1', [id])).rejects.toThrow(/cannot be deleted/);
  });

  it.each([
    ['amount', '"amount" = 1'],
    ['cost', '"cost" = 1'],
    ['type', `"type" = 'expense', "category" = 'salaries'`],
    ['method', `"method" = 'CIB'`],
    ['date', `"date" = '2026-01-01'`],
    ['number', `"reference" = 'F-2026-9999'`],
    ['source', `"source" = 'booking'`],
  ])('its %s never changes', async (_label, change) => {
    const { id } = await entryOf();
    await expect(set(id, change)).rejects.toThrow(/cannot change/);
  });

  it('its status only moves forward, and the day it counts only with it', async () => {
    const { id } = await entryOf();
    await expect(set(id, `"countedOn" = '2026-01-01'`)).rejects.toThrow(/day it counts/);
    await expect(set(id, `"status" = 'pending', "countedOn" = NULL`)).rejects.toThrow(/cannot go from confirmed to pending/);
    expect((await api.post(`/finance/${id}/void`, a.token, { reason: 'مكررة' })).status).toBe(200);
    await expect(set(id, `"status" = 'confirmed', "countedOn" = "date"`)).rejects.toThrow(/cannot go from voided/);
  });

  it('a booking or an agency with entries cannot be deleted, even straight in the database', async () => {
    const booking = (await api.post('/bookings', a.token, { customerName: 'محمي', type: 'visa', amount: 100, paidAmount: 100 })).json;
    await expect(api.db.query('DELETE FROM "GeneralBooking" WHERE id = $1', [booking.id])).rejects.toThrow(/foreign key/);
    await expect(api.db.query('UPDATE "FinanceTransaction" SET "bookingId" = NULL WHERE "bookingId" = $1', [booking.id])).rejects.toThrow(/cannot change/);
    await expect(api.db.query('DELETE FROM "Agency" WHERE id = $1', [a.user.agencyId])).rejects.toThrow(/foreign key/);
  });
});

describe('old and new values in the activity log', () => {
  const ask = async (language: string) =>
    (await (await fetch(`${api.base}/activity?page=1&pageSize=50`, { headers: { Authorization: `Bearer ${a.token}`, 'Accept-Language': language } })).json())
      .items as Array<{ action: string; details: string }>;
  /** The newest sentence recorded for an action, in both languages. */
  const logged = async (action: string) => {
    const find = async (language: string) => (await ask(language)).find((entry) => entry.action === action)?.details;
    await eventually(async () => expect(await find('ar')).toBeDefined());
    return { ar: await find('ar'), fr: await find('fr') };
  };

  it('price and cost of a booking', async () => {
    const b = (await api.post('/bookings', a.token, { customerName: 'Amine', type: 'flight', amount: 55000, cost: 40000 })).json;
    // Nothing about money changed: nothing recorded.
    await api.patch(`/bookings/${b.id}`, a.token, { notes: 'x', amount: 55000 });
    await api.patch(`/bookings/${b.id}`, a.token, { amount: 60000.5, cost: 45000 });
    expect(await logged('تعديل سعر حجز')).toEqual({
      ar: `${b.reference} (Amine): السعر من 55000 إلى 60000.5 د.ج، التكلفة من 40000 إلى 45000 د.ج`,
      fr: `${b.reference} (Amine)\u00a0: prix de 55000 à 60000.5 DA, coût de 40000 à 45000 DA`,
    });
    expect((await ask('ar')).filter((entry) => entry.action === 'تعديل سعر حجز')).toHaveLength(1);
  });

  it('prices and costs of an Umrah package', async () => {
    const pkg = (await api.post('/umrah', a.token, { name: 'Omra', status: 'open', priceQuad: 250000 })).json;
    await api.patch(`/umrah/${pkg.id}`, a.token, { capacity: 40, priceQuad: 260000, priceTriple: 0, costVisa: 12000 });
    expect(await logged('تعديل أسعار برنامج')).toEqual({
      ar: 'Omra: سعر الرباعية من 250000 إلى 260000 د.ج، تكلفة التأشيرة من 0 إلى 12000 د.ج',
      fr: 'Omra\u00a0: prix en quadruple de 250000 à 260000 DA, coût du visa de 0 à 12000 DA',
    });
    expect((await api.del(`/umrah/${pkg.id}`, a.token)).status).toBe(200);
    expect((await logged('حذف برنامج')).ar).toBe('Omra');
  });

  it('description of a manual entry', async () => {
    const entry = (await api.post('/finance', a.token, { type: 'expense', category: 'salaries', amount: 10, notes: 'Loyer', date: '2026-12-13' })).json;
    await api.patch(`/finance/${entry.id}`, a.token, { category: 'operating_costs', notes: 'Loyer 12/2026', supplierName: 'Ali' });
    expect(await logged('تعديل حركة مالية')).toEqual({
      ar: `${entry.reference}: التصنيف من «رواتب وأجور» إلى «مصروفات تشغيلية»، الملاحظات من «Loyer» إلى «Loyer 12/2026»، المورد من فارغ إلى «Ali»`,
      fr: `${entry.reference}\u00a0: catégorie de «\u00a0Salaires\u00a0» à «\u00a0Charges d’exploitation\u00a0», notes de «\u00a0Loyer\u00a0» à «\u00a0Loyer 12/2026\u00a0», fournisseur de vide à «\u00a0Ali\u00a0»`,
    });
  });
});
