import { Prisma } from '@prisma/client';
import { StreamableFile } from '@nestjs/common';
import { serializeForResponse } from './response-serializer.js';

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
        pilgrims: [{ dateOfBirth: day('1985-07-15'), pricePaid: new Prisma.Decimal('0.1') }],
      },
    ];
    expect(serializeForResponse(body)).toEqual([
      {
        pricePaid: 210000,
        customer: { dateOfBirth: '1990-01-31', passportExpiry: '2030-05-01' },
        pilgrims: [{ dateOfBirth: '1985-07-15', pricePaid: 0.1 }],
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
