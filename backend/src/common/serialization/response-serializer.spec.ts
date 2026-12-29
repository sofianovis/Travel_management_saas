import { Prisma } from '@prisma/client';
import { StreamableFile } from '@nestjs/common';
import { hiddenFieldsFor, NEVER_SENT, serializeForResponse, UMRAH_COST_FIELDS } from './response-serializer.js';

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

describe('serializeForResponse', () => {
  it('turns Decimal money into plain numbers', () => {
    expect(serializeForResponse({ amount: new Prisma.Decimal('1500.50'), cost: new Prisma.Decimal(0) })).toEqual({
      amount: 1500.5,
      cost: 0,
    });
  });

  it('sends date-only columns as YYYY-MM-DD and leaves timestamps alone', () => {
    const createdAt = new Date('2026-12-13T21:04:05.123Z');
    const out = serializeForResponse({ date: day('2026-10-04'), returnDate: null, createdAt }) as Record<string, unknown>;
    expect(out).toEqual({ date: '2026-10-04', returnDate: null, createdAt });
    expect(out.createdAt).toBeInstanceOf(Date);
  });

  it('walks nested includes and arrays', () => {
    const body = [
      {
        pricePaid: new Prisma.Decimal(210000),
        customer: { dateOfBirth: day('1990-01-31'), passportExpiry: day('2030-05-01') },
        pilgrims: [{ dateOfBirth: day('1985-07-15'), price: new Prisma.Decimal('0.1') }],
      },
    ];
    expect(serializeForResponse(body)).toEqual([
      {
        pricePaid: 210000,
        customer: { dateOfBirth: '1990-01-31', passportExpiry: '2030-05-01' },
        pilgrims: [{ dateOfBirth: '1985-07-15', price: 0.1 }],
      },
    ]);
  });

  it('keeps strings, JSON data and class instances as they are', () => {
    const file = new StreamableFile(Buffer.from('x'));
    expect(serializeForResponse(file)).toBe(file);
    // followUps is JSON written by the page: its "date" is already a string.
    expect(serializeForResponse({ followUps: [{ date: '2026-12-01', text: 'call' }] })).toEqual({
      followUps: [{ date: '2026-12-01', text: 'call' }],
    });
    expect(serializeForResponse('ok')).toBe('ok');
    expect(serializeForResponse(undefined)).toBeUndefined();
  });
});

describe('fields hidden without a right (phase 1, piece 3)', () => {
  const booking = { amount: new Prisma.Decimal(1500), cost: new Prisma.Decimal(1200), ledgerEntries: [{ amount: 100, cost: 80 }] };
  const pkg = { name: 'عمرة', priceQuad: 1000, costFlight: 400, costHotelQuad: 300, costFlightInfant: 40, costVisa: 50 };

  it('knows every cost of a programme the database holds', () => {
    const columns = Object.keys(Prisma.UmrahPackageScalarFieldEnum).filter((name) => name.startsWith('cost'));
    expect([...UMRAH_COST_FIELDS].sort()).toEqual(columns.sort());
  });

  it('drops costs everywhere in the body for those who may not see them', () => {
    const hidden = hiddenFieldsFor({ rights: [] });
    expect(serializeForResponse(booking, undefined, hidden)).toEqual({ amount: 1500, ledgerEntries: [{ amount: 100 }] });
    expect(serializeForResponse([pkg], undefined, hidden)).toEqual([{ name: 'عمرة', priceQuad: 1000 }]);
  });

  it('keeps each one for those with its right', () => {
    expect(serializeForResponse(booking, undefined, hiddenFieldsFor({ rights: ['booking.cost'] }))).toMatchObject({ cost: 1200 });
    expect(serializeForResponse(pkg, undefined, hiddenFieldsFor({ rights: ['profit.view'] }))).toEqual(pkg);
  });

  it('before sign-in, hides only what is never sent (public routes send no costs)', () => {
    expect([...hiddenFieldsFor(undefined)].sort()).toEqual([...NEVER_SENT].sort());
  });
});

describe('never sent (phase 1, piece 7)', () => {
  it('password hashes, two-step secrets and token hashes are dropped for everyone, nested too', () => {
    const row = { name: 'سارة', password: '$2b$10$x', twoFactorSecret: 'v1.abc', twoFactorEnabledAt: null, recoveryCodes: [{ codeHash: 'ff', createdAt: 'x' }] };
    const expected = { name: 'سارة', twoFactorEnabledAt: null, recoveryCodes: [{ createdAt: 'x' }] };
    expect(serializeForResponse({ user: row })).toEqual({ user: expected });
    expect(serializeForResponse(row, undefined, hiddenFieldsFor({ rights: ['booking.cost', 'profit.view'] }))).toEqual(expected);
    expect(serializeForResponse([{ tokenHash: 'h', id: 1 }], undefined, hiddenFieldsFor(undefined))).toEqual([{ id: 1 }]);
  });
});
