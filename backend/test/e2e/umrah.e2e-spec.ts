/**
 * Umrah packages and bookings (step 14): one booking per payer with its own
 * number and balance, prices agreed per pilgrim, instalments, withdrawals
 * and refunds, rooming, capacity under concurrent bookings, paged list.
 */
import { Api, Session, ledgerFor, netOf, startApi } from './support/api.js';

let api: Api;
let a: Session;
let shiftId: string;

const pkgPayload = (over: object = {}) => ({
  name: 'عمرة اختبار', status: 'open', departure: '2027-02-20', returnDate: '2027-03-06', capacity: 10,
  departurePort: '', arrivalPort: '', guideName: '', priceQuad: 100000, priceTriple: 120000, ...over,
});
const newPackage = async (over: object = {}) => (await api.post('/umrah', a.token, pkgPayload(over))).json.id as string;
const newCustomer = async (name: string, over: object = {}) => (await api.post('/customers', a.token, { name, ...over })).json.id as string;
const newCustomers = (...names: string[]) => Promise.all(names.map((name) => newCustomer(name)));

const book = (pkg: string, payer: string, travellers: string[], over: object = {}) =>
  api.post(`/umrah/${pkg}/bookings`, a.token, { customerId: payer, pilgrims: travellers.map((customerId) => ({ customerId, roomType: 'quad' })), ...over });
const pay = (id: string, amount: number, direction = 'payment', method = 'Cash') =>
  api.post(`/umrah/bookings/${id}/payments`, a.token, { direction, amount, method });
const manifest = async (pkg: string) => (await api.get(`/umrah/${pkg}`, a.token)).json.pilgrims as Array<{ id: string; customerId: string; name: string }>;
const pilgrimOf = async (pkg: string, customerId: string) => (await manifest(pkg)).find((p) => p.customerId === customerId)!.id;

beforeAll(async () => {
  api = await startApi();
  a = await api.registerAgency('umrah');
  shiftId = (await api.post('/shifts/open', a.token, { startingCash: 0 })).json.id;
});
afterAll(() => api?.stop());

describe('booking a family', () => {
  let pkg: string;
  let payer: string, wife: string, son: string;
  let bk: { id: string; reference: string };

  it('refuses a return before departure', async () => {
    expect((await api.post('/umrah', a.token, pkgPayload({ returnDate: '2027-01-01' }))).status).toBe(400);
  });

  it('gives one number and one balance; prices come from the package unless agreed otherwise', async () => {
    pkg = await newPackage();
    payer = await newCustomer('الأب', { dateOfBirth: '1980-05-01', passport: 'P111', phone: '0550112233' });
    [wife, son] = await newCustomers('الأم', 'الابن');
    const res = await api.post(`/umrah/${pkg}/bookings`, a.token, {
      customerId: payer,
      pilgrims: [
        { customerId: payer, roomType: 'quad' },
        { customerId: wife, roomType: 'triple' },
        { customerId: son, roomType: 'quad', price: 60000.5 },
      ],
      paidAmount: 80000, paymentMethod: 'CIB',
      total: 1, remaining: 0, reference: 'X', // computed by the server: ignored
    });
    expect(res.status).toBe(201);
    expect(res.json).toMatchObject({ total: 280000.5, paidAmount: 80000, remaining: 200000.5, paymentStatus: 'partial', places: 3, paymentMethod: 'CIB' });
    expect(res.json.reference).toMatch(/^U-\d{4}-0001$/);
    expect(res.json.createdBy.id).toBe(a.user.id);
    bk = res.json;
  });

  it('writes the price agreed for one pilgrim to the activity log', async () => {
    await new Promise((r) => setTimeout(r, 300)); // activity is written after the response
    const entry = (await api.get('/activity', a.token)).json.items.find((e: { details: string }) => e.details.includes(bk.reference));
    expect(entry.details).toContain('الابن: 60000.5 د.ج بدل 100000');
    expect(entry.details).not.toContain('الأم');
  });

  it('files the payment in the ledger and the open till, under the booking number', async () => {
    const rows = await ledgerFor(api, bk.reference, a.user.agencyId);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ amount: '80000.00', method: 'CIB', source: 'umrah', category: 'umrah_sales', shiftId, branchId: a.user.branchId });
  });

  it("the manifest reads each person's own file", async () => {
    const pilgrims = await manifest(pkg);
    expect(pilgrims).toHaveLength(3);
    expect(pilgrims.find((p) => p.customerId === payer)).toMatchObject({ name: 'الأب', passport: 'P111', dateOfBirth: '1980-05-01', visaStatus: 'pending' });
    await api.patch(`/customers/${wife}`, a.token, { passport: 'P222' });
    expect((await manifest(pkg)).find((p) => p.customerId === wife)).toMatchObject({ passport: 'P222' });
  });

  it('takes instalments up to the total, and gives refunds back', async () => {
    expect((await pay(bk.id, 200001)).status).toBe(400);
    expect((await pay(bk.id, 200000.5, 'payment', 'BaridiMob')).json).toMatchObject({ remaining: 0, paymentStatus: 'paid', paymentMethod: 'BaridiMob' });
    expect((await pay(bk.id, 280001, 'refund')).status).toBe(400);
    expect((await pay(bk.id, 100000.5, 'refund')).json).toMatchObject({ paidAmount: 180000, remaining: 100000.5 });
    expect(netOf(await ledgerFor(api, bk.reference, a.user.agencyId))).toBe(180000);
  });

  it("changing the package's price leaves earlier pilgrims alone", async () => {
    await api.patch(`/umrah/${pkg}`, a.token, { priceQuad: 150000 });
    const detail = (await api.get(`/umrah/${pkg}`, a.token)).json;
    expect(detail.bookings[0].total).toBe(280000.5);
    expect(detail.booked).toBe(3);
  });

  it('a price can change, but not below what was paid', async () => {
    const id = await pilgrimOf(pkg, son);
    expect((await api.patch(`/umrah/pilgrims/${id}`, a.token, { price: 70000 })).json.price).toBe(70000);
    expect((await pay(bk.id, 110000)).json.remaining).toBe(0); // 290 000 paid
    expect((await api.patch(`/umrah/pilgrims/${id}`, a.token, { price: 60000 })).status).toBe(400);
  });

  it('a withdrawal refunds up to the surplus and keeps the rest as a fee', async () => {
    const id = await pilgrimOf(pkg, son); // 70 000
    const withdraw = (refundAmount?: number, ids = [id]) =>
      api.post(`/umrah/bookings/${bk.id}/withdraw`, a.token, { pilgrimIds: ids, refundAmount, method: 'Cash' });
    expect((await withdraw(undefined)).status).toBe(400); // keeping the money must be a choice
    expect((await withdraw(70001)).status).toBe(400);
    const res = await withdraw(50000);
    expect(res.status).toBe(200);
    expect(res.json).toMatchObject({ places: 2, cancellationFees: 20000, paidAmount: 240000, total: 240000, remaining: 0 });
    expect((await withdraw(0)).status).toBe(404); // already gone
    // Refunding the fee later brings it down instead of showing it as owed.
    expect((await pay(bk.id, 20000, 'refund')).json).toMatchObject({ cancellationFees: 0, paidAmount: 220000, remaining: 0 });
  });

  it("shows trips on each traveller's file and the balance on the payer's", async () => {
    const wifeFile = (await api.get(`/customers/${wife}`, a.token)).json;
    expect(wifeFile.pilgrims).toHaveLength(1);
    expect(wifeFile.pilgrims[0].package.id).toBe(pkg);
    expect(wifeFile.umrahBookings).toEqual([]);
    expect((await api.get(`/customers/${payer}`, a.token)).json.umrahBookings[0]).toMatchObject({ reference: bk.reference, places: 2, total: 220000, remaining: 0 });
  });

  it('a traveller or payer cannot be deleted', async () => {
    const refused = await api.del(`/customers/${wife}`, a.token);
    expect(refused.status).toBe(409);
    expect(refused.json.message).toContain('رحلات عمرة: 1');
  });

  it('a package that ever had money on it is closed, never deleted', async () => {
    expect((await api.del(`/umrah/${pkg}`, a.token)).status).toBe(409);
    const ids = (await manifest(pkg)).map((p) => p.id);
    const all = await api.post(`/umrah/bookings/${bk.id}/withdraw`, a.token, { pilgrimIds: ids, refundAmount: 210000 });
    expect(all.json).toMatchObject({ places: 0, cancellationFees: 10000, total: 10000, remaining: 0 });
    await pay(bk.id, 10000, 'refund');
    expect(netOf(await ledgerFor(api, bk.reference, a.user.agencyId))).toBe(0);
    const refused = await api.del(`/umrah/${pkg}`, a.token);
    expect(refused.status).toBe(409);
    expect(refused.json.message).toContain('أغلقه');
    expect((await api.patch(`/umrah/${pkg}`, a.token, { status: 'closed' })).json).toMatchObject({ status: 'closed', booked: 0, everPaid: true });
  });

  it('one entered by mistake, where nobody paid, can be deleted with its withdrawn bookings', async () => {
    const mistake = await newPackage();
    const booked = (await book(mistake, payer, [son])).json;
    await api.post(`/umrah/bookings/${booked.id}/withdraw`, a.token, { pilgrimIds: [await pilgrimOf(mistake, son)], refundAmount: 0 });
    expect((await api.get(`/umrah/${mistake}`, a.token)).json).toMatchObject({ booked: 0, everPaid: false });
    expect((await api.del(`/umrah/${mistake}`, a.token)).status).toBe(200);
    expect((await api.get(`/umrah/${mistake}`, a.token)).status).toBe(404);
  });
});

describe('what a booking refuses', () => {
  it('a blacklisted payer or traveller', async () => {
    const pkg = await newPackage();
    const blocked = await newCustomer('محظور', { tags: ['محظور (Blacklist)'] });
    const clean = await newCustomer('سليم');
    expect((await book(pkg, blocked, [clean])).status).toBe(409);
    expect((await book(pkg, clean, [clean, blocked])).status).toBe(409);
    expect(await manifest(pkg)).toEqual([]);
  });

  it('the same person twice on a trip; a payer may stay home', async () => {
    const pkg = await newPackage();
    const [payer, x] = await newCustomers('دافع', 'مسافر');
    expect((await book(pkg, payer, [x, x])).status).toBe(400);
    expect((await book(pkg, payer, [x])).status).toBe(201);
    const again = await book(pkg, payer, [x]);
    expect(again.status).toBe(409);
    expect(again.json.message).toContain('مسافر');
  });

  it.each(['draft', 'closed', 'completed'])('a %s package', async (status) => {
    const pkg = await newPackage({ status });
    const x = await newCustomer('مسافر');
    expect((await book(pkg, x, [x])).status).toBe(409);
  });

  it('a room type without a price, unless one is agreed', async () => {
    const pkg = await newPackage();
    const x = await newCustomer('مسافر');
    const inDouble = (price?: number) => api.post(`/umrah/${pkg}/bookings`, a.token, { customerId: x, pilgrims: [{ customerId: x, roomType: 'double', price }] });
    expect((await inDouble()).status).toBe(400);
    expect((await inDouble(90000)).json.total).toBe(90000);
  });

  it('more money than the price', async () => {
    const pkg = await newPackage();
    const x = await newCustomer('مسافر');
    expect((await book(pkg, x, [x], { paidAmount: 100001 })).status).toBe(400);
  });

  it('a seat past the capacity, even when two are sold at once', async () => {
    const pkg = await newPackage({ capacity: 3 });
    const people = await newCustomers('م1', 'م2', 'م3', 'م4');
    const replies = await Promise.all([book(pkg, people[0], people.slice(0, 2)), book(pkg, people[2], people.slice(2))]);
    expect(replies.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await manifest(pkg)).toHaveLength(2);
    expect((await api.patch(`/umrah/${pkg}`, a.token, { capacity: 1 })).status).toBe(400);
  });

  it('gives different numbers to bookings made at once', async () => {
    const pkg = await newPackage();
    const people = await newCustomers('ر1', 'ر2', 'ر3', 'ر4');
    const refs = (await Promise.all(people.map((x) => book(pkg, x, [x])))).map((r) => r.json.reference);
    expect(new Set(refs).size).toBe(4);
  });
});

describe('the manifest', () => {
  let pkg: string;
  let ids: string[];
  const edit = (index: number, body: object) => api.patch(`/umrah/pilgrims/${ids[index]}`, a.token, body);

  beforeAll(async () => {
    pkg = await newPackage();
    const people = await newCustomers('غ1', 'غ2', 'غ3');
    await api.post(`/umrah/${pkg}/bookings`, a.token, {
      customerId: people[0], pilgrims: people.map((customerId) => ({ customerId, roomType: 'double', price: 1000 })),
    });
    ids = (await manifest(pkg)).map((p) => p.id);
  });

  it('keeps visa details per person, with a rejected status', async () => {
    const res = await edit(0, { visaStatus: 'rejected', visaNumber: 'V-1', busNumber: '2' });
    expect(res.json).toMatchObject({ visaStatus: 'rejected', visaNumber: 'V-1', busNumber: '2', price: 1000 });
    expect((await manifest(pkg)).filter((p) => (p as { visaNumber?: string }).visaNumber)).toHaveLength(1);
    expect((await edit(0, { visaStatus: 'في السفارة' })).status).toBe(400);
  });

  it('gives a contract what it prints about the pilgrim and the payer', async () => {
    const contract = {
      name: 'صاحب العقد', nameLatin: 'SAHIB', passport: 'P900', address: '8 حي النصر', wilaya: 'البليدة',
      gender: 'male', dateOfBirth: '1975-03-12', placeOfBirth: 'البليدة', passportIssue: '2023-05-02', passportExpiry: '2033-05-01',
    };
    const trip = await newPackage();
    const person = await newCustomer(contract.name, contract);
    await book(trip, person, [person]);
    const { pilgrims, bookings } = (await api.get(`/umrah/${trip}`, a.token)).json;
    // Dates without a time, as everywhere.
    expect(pilgrims[0]).toMatchObject(contract);
    const { name, nameLatin, passport, address, wilaya } = contract;
    expect(bookings[0].customer).toMatchObject({ id: person, name, nameLatin, passport, address, wilaya });
  });

  it('a room holds its type and no more people than its beds', async () => {
    expect((await edit(0, { roomNumber: '101' })).status).toBe(200);
    expect((await edit(1, { roomNumber: '101' })).status).toBe(200);
    expect((await edit(2, { roomNumber: '101' })).status).toBe(409);
    expect((await edit(0, { roomNumber: '101' })).status).toBe(200); // already in it
    // Changing the type frees the bed; the room still refuses another type.
    expect((await edit(1, { roomType: 'quad' })).json).toMatchObject({ roomType: 'quad', roomNumber: null });
    expect((await edit(1, { roomNumber: '101' })).status).toBe(409);
    expect((await edit(2, { roomNumber: '101' })).status).toBe(200);
  });
});

describe('children and infants', () => {
  let pkg: string;
  let family: Record<'father' | 'mother' | 'son' | 'girl' | 'baby', string>;
  const lineOf = async (id: string) => (await api.get(`/umrah/${pkg}`, a.token)).json.pilgrims.find((p: { customerId: string }) => p.customerId === id);
  const edit = async (id: string, body: object) => api.patch(`/umrah/pilgrims/${(await lineOf(id)).id}`, a.token, body);
  const seats = async () => {
    const { booked, infants } = (await api.get(`/umrah/${pkg}`, a.token)).json;
    return { booked, infants };
  };

  beforeAll(async () => {
    pkg = await newPackage({
      capacity: 4, priceDouble: 150000, priceChildBed: 90000, priceChildNoBed: 70000, priceInfant: 20000,
      costFlight: 50000, costFlightInfant: 5000, costVisa: 10000, costHotelDouble: 40000,
    });
    family = {
      father: await newCustomer('أب'), mother: await newCustomer('أم'),
      son: await newCustomer('ابن', { dateOfBirth: '2018-06-01' }), girl: await newCustomer('بنت', { dateOfBirth: '2022-06-01' }),
      baby: await newCustomer('رضيع', { dateOfBirth: '2025-02-21' }),
    };
  });

  it('each has their own price; an infant takes no seat', async () => {
    const res = await api.post(`/umrah/${pkg}/bookings`, a.token, {
      customerId: family.father,
      pilgrims: [
        { customerId: family.father, roomType: 'double' },
        { customerId: family.mother, roomType: 'double', kind: 'adult' },
        { customerId: family.son, roomType: 'double', kind: 'child_bed' },
        { customerId: family.girl, roomType: 'double', kind: 'child_no_bed' },
        { customerId: family.baby, roomType: 'double', kind: 'infant' },
      ],
    });
    expect(res.status, JSON.stringify(res.json)).toBe(201);
    expect(res.json).toMatchObject({ total: 480000, places: 5 });
    expect(await seats()).toEqual({ booked: 4, infants: 1 });
    const summary = (await api.get('/umrah/summary', a.token)).json.find((p: { id: string }) => p.id === pkg);
    expect(summary).toMatchObject({ booked: 4, capacity: 4 });
    expect(summary).not.toHaveProperty('pilgrims');
    const listed = (await api.get('/umrah?pageSize=100', a.token)).json.items.find((p: { id: string }) => p.id === pkg);
    expect(listed).toMatchObject({ booked: 4, infants: 1 });
    expect(listed).not.toHaveProperty('pilgrims');
  });

  it('a full programme still takes an infant, nobody else', async () => {
    const [late, newborn] = await newCustomers('متأخر', 'مولود');
    const add = (customerId: string, kind: string) =>
      api.post(`/umrah/${pkg}/bookings`, a.token, { customerId, pilgrims: [{ customerId, roomType: 'quad', kind }] });
    expect((await add(late, 'child_no_bed')).status).toBe(409);
    expect((await add(newborn, 'infant')).json.total).toBe(20000);
    expect(await seats()).toEqual({ booked: 4, infants: 2 });
    // Turned into a child, they need a seat that is not there.
    expect((await edit(newborn, { kind: 'child_no_bed' })).status).toBe(409);
    expect((await api.patch(`/umrah/${pkg}`, a.token, { capacity: 3 })).status).toBe(400);
    expect((await api.patch(`/umrah/${pkg}`, a.token, { capacity: 5 })).status).toBe(200);
    expect((await edit(newborn, { kind: 'child_no_bed' })).json).toMatchObject({ kind: 'child_no_bed', price: 20000 });
    expect(await seats()).toEqual({ booked: 5, infants: 1 });
  });

  it('refuses as an infant someone who is two when leaving', async () => {
    const other = await newPackage({ priceInfant: 20000 });
    const two = await newCustomer('ابن سنتين', { dateOfBirth: '2025-02-20' });
    const res = await api.post(`/umrah/${other}/bookings`, a.token, { customerId: two, pilgrims: [{ customerId: two, roomType: 'quad', kind: 'infant' }] });
    expect(res.status).toBe(400);
    expect(res.json.message).toContain('ابن سنتين');
    expect((await edit(family.girl, { kind: 'infant' })).status).toBe(400);
  });

  it('those without a bed fit in a full room', async () => {
    for (const who of [family.father, family.mother]) expect((await edit(who, { roomNumber: '7' })).status).toBe(200);
    expect((await edit(family.son, { roomNumber: '7' })).status).toBe(409);
    expect((await edit(family.girl, { roomNumber: '7' })).status).toBe(200);
    expect((await edit(family.baby, { roomNumber: '7' })).status).toBe(200);
    // A bed is needed from now on: the place in the full room is given up.
    expect((await edit(family.girl, { kind: 'child_bed' })).json).toMatchObject({ kind: 'child_bed', roomNumber: null });
    // Giving up a bed keeps the room.
    expect((await edit(family.mother, { kind: 'child_no_bed' })).json).toMatchObject({ kind: 'child_no_bed', roomNumber: '7' });
    expect((await edit(family.son, { roomNumber: '7' })).status).toBe(200);
  });

  it('a programme with only an infant left is not deleted', async () => {
    const only = await newPackage({ priceInfant: 1 });
    const x = await newCustomer('وحيد');
    await api.post(`/umrah/${only}/bookings`, a.token, { customerId: x, pilgrims: [{ customerId: x, roomType: 'quad', kind: 'infant' }] });
    expect((await api.del(`/umrah/${only}`, a.token)).status).toBe(409);
  });

  it('sells single and five-person rooms', async () => {
    const rooms = await newPackage({ priceQuint: 80000, priceSingle: 200000 });
    const [x, y] = await newCustomers('خماسية', 'فردية');
    const res = await api.post(`/umrah/${rooms}/bookings`, a.token, {
      customerId: x, pilgrims: [{ customerId: x, roomType: 'quint' }, { customerId: y, roomType: 'single' }],
    });
    expect(res.json.total).toBe(280000);
  });
});

describe('the offer: season, stays, days and services', () => {
  let agency: Session;
  let pkg: string;
  const stays = [
    { city: 'madinah', hotel: 'فندق المدينة', arrival: '2027-02-21', nights: 5, distance: 300, meals: 'breakfast' },
    { city: 'makkah', hotel: 'فندق مكة', arrival: '2027-02-26', nights: 6, distance: 650, meals: 'half_board' },
    { city: 'other', otherCity: 'الطائف', hotel: 'فندق الطائف', arrival: '2027-03-04', nights: 2, distance: 90, meals: '' },
  ];
  const detail = async () => (await api.get(`/umrah/${pkg}`, agency.token)).json;
  const change = (body: object, token = agency.token) => api.patch(`/umrah/${pkg}`, token, body);

  beforeAll(async () => {
    agency = await api.registerAgency('umrah-offer');
  });

  it('stores the whole offer and proposes the season of the departure', async () => {
    const res = await api.post('/umrah', agency.token, pkgPayload({
      stays,
      days: [{ day: 3, details: 'زيارة مسجد قباء' }, { day: 1, details: 'السفر من الجزائر' }],
      included: ['التأشيرة', ' النقل ', ''], excluded: ['الوجبات'],
    }));
    expect(res.status).toBe(201);
    pkg = res.json.id;
    const saved = await detail();
    expect(saved).toMatchObject({
      season: 1448,
      stays: [
        stays[0],
        stays[1],
        { ...stays[2], distance: null, meals: null }, // no Haram there
      ],
      days: [{ day: 1, details: 'السفر من الجزائر' }, { day: 3, details: 'زيارة مسجد قباء' }],
      included: ['التأشيرة', 'النقل'],
      excluded: ['الوجبات'],
    });
    expect(Object.keys(saved.stays[0]).sort()).toEqual(['arrival', 'city', 'distance', 'hotel', 'id', 'meals', 'nights', 'otherCity']);
  });

  it('the list shows the stays, and leaves the rest to the page of the programme', async () => {
    const [row] = (await api.get('/umrah', agency.token)).json.items;
    expect(row.stays.map((s: { city: string }) => s.city)).toEqual(['madinah', 'makkah', 'other']);
    for (const field of ['days', 'included', 'excluded']) expect(row).not.toHaveProperty(field);
  });

  it('keeps the stays that remain, in their new order', async () => {
    const [first, second] = (await detail()).stays;
    const res = await change({
      stays: [
        { id: second.id, city: 'makkah', hotel: 'فندق آخر', arrival: '2027-02-20', nights: 7 },
        { city: 'jeddah', distance: 100 },
        { id: first.id, city: 'madinah', arrival: '2027-02-28', nights: 6 },
        { id: first.id, city: 'madinah' }, // the same one twice: the second is new
      ],
    });
    expect(res.status).toBe(200);
    const after = (await detail()).stays as Array<{ id: string; city: string; hotel: string | null; distance: number | null }>;
    expect(after.map((s) => s.city)).toEqual(['makkah', 'jeddah', 'madinah', 'madinah']);
    expect([after[0].id, after[2].id]).toEqual([second.id, first.id]);
    expect(new Set(after.map((s) => s.id)).size).toBe(4);
    // A stay is sent whole: what is left out is cleared.
    expect(after[0]).toMatchObject({ hotel: 'فندق آخر', distance: null, meals: null });
    expect(after[1].distance).toBeNull();
  });

  it('refuses stays outside the trip or over each other, and changes nothing', async () => {
    const before = await detail();
    for (const wrong of [
      [{ city: 'makkah', arrival: '2027-02-19', nights: 2 }],
      [{ city: 'makkah', arrival: '2027-03-01', nights: 6 }],
      [{ city: 'makkah', arrival: '2027-02-20', nights: 5 }, { city: 'madinah', arrival: '2027-02-24', nights: 2 }],
    ]) {
      expect((await change({ name: 'لا', stays: wrong })).status).toBe(400);
    }
    // New dates for the trip must suit the stays already there.
    const moved = await change({ departure: '2027-02-22' });
    expect(moved).toMatchObject({ status: 400, json: { message: expect.stringContaining('الفندق 1') } });
    expect(await detail()).toEqual(before);
    expect((await change({ departure: '2027-02-22', stays: [{ city: 'makkah', arrival: '2027-02-22', nights: 7 }] })).status).toBe(200);
  });

  it('replaces the days, and refuses one after the return', async () => {
    expect((await change({ days: [{ day: 14, details: 'خارج الرحلة' }] })).status).toBe(400); // 22/02 to 06/03: 13 days
    expect((await change({ days: [{ day: 13, details: 'العودة' }] })).status).toBe(200);
    expect((await detail()).days).toEqual([{ day: 13, details: 'العودة' }]);
    // A shorter trip keeps what was written; the page points at it.
    expect((await change({ returnDate: '2027-03-04' })).status).toBe(200);
    expect((await detail()).days).toHaveLength(1);
  });

  it('other edits leave the offer alone', async () => {
    const before = await detail();
    expect((await change({ status: 'closed' })).status).toBe(200);
    expect(await detail()).toEqual({ ...before, status: 'closed' });
  });

  it('another agency cannot touch the stays', async () => {
    const [{ id }] = (await detail()).stays;
    expect((await change({ stays: [] }, a.token)).status).toBe(404);
    // Its id sent on another package makes a new stay there, and moves nothing.
    const other = await newPackage();
    expect((await api.patch(`/umrah/${other}`, a.token, { stays: [{ id, city: 'jeddah' }] })).status).toBe(200);
    expect((await api.get(`/umrah/${other}`, a.token)).json.stays[0].id).not.toBe(id);
    expect((await detail()).stays).toMatchObject([{ id, city: 'makkah' }]);
  });

  it('works in one season at a time', async () => {
    const create = async (over: object) => (await api.post('/umrah', agency.token, pkgPayload(over))).json;
    expect(await create({ name: 'عمرة المولد', departure: '2027-08-10', returnDate: '2027-08-20', stays: [] })).toMatchObject({ season: 1449 });
    const early = await create({ name: 'عمرة ذي الحجة', departure: '2026-06-02', returnDate: '2026-06-12', season: 1447 });
    expect(early.season).toBe(1447); // corrected by hand
    expect((await api.get('/umrah/seasons', agency.token)).json).toEqual([1449, 1448, 1447]);
    expect((await api.get('/umrah?season=1449', agency.token)).json).toMatchObject({ total: 1, items: [{ name: 'عمرة المولد' }] });
    expect((await api.get('/umrah', agency.token)).json.total).toBe(3);
    expect((await api.get('/umrah?season=x', agency.token)).status).toBe(400);

    const x = (await api.post('/customers', agency.token, { name: 'سعاد' })).json.id;
    await api.post(`/umrah/${early.id}/bookings`, agency.token, { customerId: x, pilgrims: [{ customerId: x, roomType: 'quad' }] });
    const stats = async (query: string) => (await api.get(`/umrah/stats${query}`, agency.token)).json;
    expect(await stats('?season=1447')).toEqual({ open: 1, pilgrims: 1, freeSeats: 9, outstanding: 100000 });
    expect(await stats('?season=1449')).toEqual({ open: 1, pilgrims: 0, freeSeats: 10, outstanding: 0 });
    expect(await stats('')).toEqual({ open: 2, pilgrims: 1, freeSeats: 19, outstanding: 100000 });

    expect((await api.patch(`/umrah/${early.id}`, agency.token, { season: '1448' })).json.season).toBe(1448);
    expect((await api.patch(`/umrah/${early.id}`, agency.token, { season: '' })).json.season).toBe(1448);
  });

  it('refuses a departure centuries away instead of inventing a season', async () => {
    expect((await api.post('/umrah', agency.token, pkgPayload({ departure: '0202-02-20', returnDate: '' }))).status).toBe(400);
  });

  it('the database refuses an unnamed city, and drops the offer with its programme', async () => {
    const insert = (city: string, other: string | null) =>
      api.db.query('INSERT INTO "UmrahStay" ("id", "packageId", "position", "city", "otherCity") VALUES (gen_random_uuid()::text, $1, 9, $2, $3)', [pkg, city, other]);
    await expect(insert('other', null)).rejects.toThrow(/UmrahStay_otherCity_check/);
    await expect(insert('makkah', 'مكة')).rejects.toThrow(/UmrahStay_otherCity_check/);
    expect((await api.del(`/umrah/${pkg}`, agency.token)).status).toBe(200);
    const { rows } = await api.db.query<{ n: number }>(
      'SELECT (SELECT count(*) FROM "UmrahStay" WHERE "packageId" = $1)::int + (SELECT count(*) FROM "UmrahDay" WHERE "packageId" = $1)::int AS n', [pkg],
    );
    expect(rows[0].n).toBe(0);
  });
});

describe('lists', () => {
  let lists: Session;

  beforeAll(async () => {
    lists = await api.registerAgency('umrah-lists');
    const create = (body: object) => api.post('/umrah', lists.token, { priceQuad: 1000, ...body });
    const ramadan = (await create({ name: 'عمرة رمضان', status: 'open', departure: '2027-02-20', capacity: 5, stays: [{ city: 'makkah', hotel: 'Swissotel' }] })).json.id;
    await create({ name: 'عمرة شعبان', status: 'closed', departure: '2027-01-20', capacity: 5 });
    await create({ name: 'بلا تاريخ', status: 'open', capacity: 5 });
    const x = (await api.post('/customers', lists.token, { name: 'خديجة', passport: 'PX9', phone: '0661000000' })).json.id;
    await api.post(`/umrah/${ramadan}/bookings`, lists.token, { customerId: x, pilgrims: [{ customerId: x, roomType: 'quad' }], paidAmount: 400 });
  });
  const names = async (query: string) => (await api.get(`/umrah?${query}`, lists.token)).json.items.map((p: { name: string }) => p.name);

  it('pages, sorts and filters', async () => {
    expect(await names('')).toEqual(['عمرة رمضان', 'عمرة شعبان', 'بلا تاريخ']);
    expect(await names('direction=asc')).toEqual(['عمرة شعبان', 'عمرة رمضان', 'بلا تاريخ']);
    expect(await names('status=closed')).toEqual(['عمرة شعبان']);
    expect(await names('season=1448&status=open&search=رمضان')).toEqual(['عمرة رمضان']);
    expect(await names('season=1440')).toEqual([]);
    const page2 = (await api.get('/umrah?pageSize=2&page=2', lists.token)).json;
    expect(page2).toMatchObject({ total: 3, page: 2, pageSize: 2 });
    expect(page2.items).toHaveLength(1);
    expect((await api.get('/umrah?status=مغلق', lists.token)).status).toBe(400);
  });

  it('finds a package by hotel, traveller, passport or booking number', async () => {
    for (const term of ['swiss', 'خديجة', 'px9', 'u-2']) expect(await names(`search=${encodeURIComponent(term)}`), term).toEqual(['عمرة رمضان']);
  });

  it('counts in stats, summary and the list of balances', async () => {
    expect((await api.get('/umrah/stats', lists.token)).json).toEqual({ open: 2, pilgrims: 1, freeSeats: 9, outstanding: 600 });
    const summary = (await api.get('/umrah/summary', lists.token)).json;
    expect(summary).toHaveLength(3);
    expect(summary[0]).toMatchObject({ name: 'عمرة رمضان', booked: 1, capacity: 5 });
    const bookings = (await api.get('/umrah/bookings', lists.token)).json;
    expect(bookings).toHaveLength(1);
    expect(bookings[0]).toMatchObject({
      customerName: 'خديجة', phone: '0661000000', total: 1000, remaining: 600,
      package: { name: 'عمرة رمضان' }, pilgrims: [{ name: 'خديجة', passport: 'PX9' }],
    });
  });
});

it('the till holds exactly the cash taken less the cash refunded', async () => {
  const { rows } = await api.db.query<{ net: number }>(
    `SELECT sum(CASE type WHEN 'income' THEN amount ELSE -amount END)::float AS net FROM "FinanceTransaction" WHERE "shiftId" = $1 AND method = 'Cash'`,
    [shiftId],
  );
  const closed = (await api.patch(`/shifts/${shiftId}/close`, a.token, { actualEndingCash: 0 })).json;
  expect(closed.expectedEndingCash).toBe(rows[0].net);
});
