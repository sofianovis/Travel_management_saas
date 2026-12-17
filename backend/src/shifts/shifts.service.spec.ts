import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { ShiftsService } from './shifts.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { Prisma } from '@prisma/client';

/** Prisma returns money columns (numeric) as Decimal. */
const dec = (value: number | string) => new Prisma.Decimal(value);
/** Decimal fields of an update, as strings, for exact comparison. */
const asStrings = (data: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(data).map(([k, v]) => [k, Prisma.Decimal.isDecimal(v) ? String(v) : v]));

/** A minimal Prisma stand-in: only the calls ShiftsService makes. */
function fakePrisma() {
  const db = {
    tillShift: {
      findFirst: vi.fn(),
      create: vi.fn((args: { data: object }) => ({ id: 'new', ...args.data })),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      findUniqueOrThrow: vi.fn().mockResolvedValue({ id: 's1', status: 'CLOSED' }),
      findMany: vi.fn(),
    },
    financeTransaction: { groupBy: vi.fn() },
    branch: { findFirst: vi.fn() },
    $transaction: vi.fn((fn: (tx: unknown) => unknown) => fn(db)),
  };
  return db;
}

const openShift = { id: 's1', agencyId: 'a1', userId: 'u1', status: 'OPEN', startingCash: dec(10_000) };

describe('ShiftsService.close', () => {
  it('expects starting cash + cash income - cash expenses, and records the gap', async () => {
    const db = fakePrisma();
    db.tillShift.findFirst.mockResolvedValue(openShift);
    db.financeTransaction.groupBy.mockResolvedValue([
      { type: 'income', _sum: { amount: dec('45000.10') } },
      { type: 'expense', _sum: { amount: dec('12000.20') } },
    ]);
    const service = new ShiftsService(db as unknown as PrismaService);

    await service.close('s1', 'u1', 'a1', 42_000);

    // Only cash entries linked to this shift, and not voided, are summed.
    expect(db.financeTransaction.groupBy.mock.calls[0][0].where).toEqual({
      shiftId: 's1',
      method: 'Cash',
      status: 'confirmed',
    });
    const update = db.tillShift.updateMany.mock.calls[0][0];
    expect(update.where).toEqual({ id: 's1', status: 'OPEN' });
    expect(asStrings(update.data)).toMatchObject({
      status: 'CLOSED',
      actualEndingCash: 42_000,
      expectedEndingCash: '42999.9', // 10 000 + 45 000.10 - 12 000.20, exactly
      discrepancy: '-999.9',
    });
  });

  it('is exact where floating point is not (0.1 + 0.2)', async () => {
    const db = fakePrisma();
    db.tillShift.findFirst.mockResolvedValue({ ...openShift, startingCash: dec('0.1') });
    db.financeTransaction.groupBy.mockResolvedValue([{ type: 'income', _sum: { amount: dec('0.2') } }]);
    await new ShiftsService(db as unknown as PrismaService).close('s1', 'u1', 'a1', 0.3);
    expect(asStrings(db.tillShift.updateMany.mock.calls[0][0].data)).toMatchObject({ expectedEndingCash: '0.3', discrepancy: '0' });
  });

  it('with no linked entries, expects the starting cash', async () => {
    const db = fakePrisma();
    db.tillShift.findFirst.mockResolvedValue(openShift);
    db.financeTransaction.groupBy.mockResolvedValue([]);
    await new ShiftsService(db as unknown as PrismaService).close('s1', 'u1', 'a1', 10_000);
    expect(asStrings(db.tillShift.updateMany.mock.calls[0][0].data)).toMatchObject({ expectedEndingCash: '10000', discrepancy: '0' });
  });

  it("404 for a shift that is not the caller's", async () => {
    const db = fakePrisma();
    db.tillShift.findFirst.mockResolvedValue(null);
    await expect(new ShiftsService(db as unknown as PrismaService).close('s1', 'u2', 'a1', 0)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('409 when already closed, including by a parallel request', async () => {
    const db = fakePrisma();
    db.tillShift.findFirst.mockResolvedValue({ ...openShift, status: 'CLOSED' });
    const service = new ShiftsService(db as unknown as PrismaService);
    await expect(service.close('s1', 'u1', 'a1', 0)).rejects.toBeInstanceOf(ConflictException);

    db.tillShift.findFirst.mockResolvedValue(openShift);
    db.financeTransaction.groupBy.mockResolvedValue([]);
    db.tillShift.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.close('s1', 'u1', 'a1', 0)).rejects.toBeInstanceOf(ConflictException);
  });
});

describe('ShiftsService.open', () => {
  it('409 when the user already has an open shift', async () => {
    const db = fakePrisma();
    db.tillShift.findFirst.mockResolvedValue({ id: 's1' });
    await expect(new ShiftsService(db as unknown as PrismaService).open('u1', 'a1', null, 0)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(db.tillShift.create).not.toHaveBeenCalled();
  });

  it("400 for a branch outside the caller's agency", async () => {
    const db = fakePrisma();
    db.branch.findFirst.mockResolvedValue(null);
    await expect(new ShiftsService(db as unknown as PrismaService).open('u1', 'a1', 'b-other', 0)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('409 when a simultaneous request opened one first (unique index)', async () => {
    const db = fakePrisma();
    db.tillShift.findFirst.mockResolvedValue(null);
    db.tillShift.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('Unique constraint failed', { code: 'P2002', clientVersion: 'test' }),
    );
    await expect(new ShiftsService(db as unknown as PrismaService).open('u1', 'a1', null, 0)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('opens a shift with the given starting cash', async () => {
    const db = fakePrisma();
    db.tillShift.findFirst.mockResolvedValue(null);
    db.branch.findFirst.mockResolvedValue({ id: 'b1' });
    const shift = await new ShiftsService(db as unknown as PrismaService).open('u1', 'a1', 'b1', 5_000);
    expect(shift).toMatchObject({ userId: 'u1', agencyId: 'a1', branchId: 'b1', startingCash: 5_000, status: 'OPEN' });
  });
});
