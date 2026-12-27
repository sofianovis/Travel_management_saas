import { ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { RIGHTS } from '../auth/rights.js';
import { assertUnchanged, markOf, mergeList, noteEdit } from './record-edits.js';

const AT = new Date('2026-12-27T13:32:00.000Z');
const everything = { userId: 'me', rights: RIGHTS };

/** The part of the database these functions use: the last change of each field. */
function edits(lines: Array<{ field: string; userId: string; name: string; left: unknown }> = []) {
  const written: string[] = [];
  const recordEdit = {
    findMany: async ({ where }: any) =>
      lines.filter(({ field }) => where.field.in.includes(field)).map(({ field, userId, name, left }) => ({ field, userId, changedAt: AT, mark: markOf(left), user: { name } })),
    upsert: async ({ create }: any) => void written.push(create.field),
  };
  return { tx: { recordEdit } as unknown as Prisma.TransactionClient, written };
}

/** The 409's body, or null when the edit is accepted. */
async function refusal(sent: { base?: Record<string, unknown> } & Record<string, unknown>, current: object, user: any = everything, lines?: Parameters<typeof edits>[0]) {
  try {
    await assertUnchanged(edits(lines).tx, user, 'record', sent, current);
    return null;
  } catch (error) {
    expect(error).toBeInstanceOf(ConflictException);
    return (error as ConflictException).getResponse() as any;
  }
}

describe('assertUnchanged', () => {
  it('accepts a field that still holds what the page read, whatever happened to the others', async () => {
    expect(await refusal({ phone: '2', base: { phone: '1' } }, { phone: '1', address: 'changed by a colleague' })).toBeNull();
  });

  it('compares what the API sends: amounts, days, and nothing written as null, "" or a missing value', async () => {
    const stored = { amount: new Prisma.Decimal('1500.50'), date: new Date('2027-02-20T00:00:00.000Z'), notes: null, email: '' };
    expect(await refusal({ amount: 1, date: '2027-03-01', notes: 'x', email: 'y', base: { amount: 1500.5, date: '2027-02-20', notes: '', email: null } }, stored)).toBeNull();
  });

  it('refuses a field a colleague changed, with who, when, and the record as it is now', async () => {
    const body = await refusal({ phone: '3', address: 'b', base: { phone: '1', address: 'a' } }, { phone: '2', address: 'a' }, everything, [
      { field: 'phone', userId: 'other', name: 'سمير', left: '2' },
    ]);
    expect(body).toMatchObject({
      statusCode: 409, code: 'changed_meanwhile', current: { phone: '2', address: 'a' },
      changes: [{ field: 'phone', by: 'سمير', own: false, at: AT }],
    });
    // Without a request there is no language: Arabic. 13:32 UTC is 14:32 in Algeria.
    expect(body.message).toContain('سمير');
    expect(body.message).toContain('14:32');
  });

  it('says so when it was the same person, or when nobody knows', async () => {
    const mine = await refusal({ phone: '3', base: { phone: '1' } }, { phone: '2' }, everything, [{ field: 'phone', userId: 'me', name: 'أنا', left: '2' }]);
    expect(mine.changes[0].own).toBe(true);
    const nobody = await refusal({ phone: '3', base: { phone: '1' } }, { phone: '2' });
    expect(nobody.changes).toEqual([{ field: 'phone', by: null, own: false, at: null }]);
  });

  it('names nobody when something else changed the field after that edit', async () => {
    const body = await refusal({ phone: '4', base: { phone: '1' } }, { phone: '3' }, everything, [{ field: 'phone', userId: 'other', name: 'سمير', left: '2' }]);
    expect(body.changes).toEqual([{ field: 'phone', by: null, own: false, at: null }]);
  });

  it('accepts the same edit sent twice, also when the first gave an id to what was added', async () => {
    expect(await refusal({ phone: '2', base: { phone: '1' } }, { phone: '2' })).toBeNull();
    const stays = [{ id: 'stored', city: 'makkah', hotel: null }];
    expect(await refusal({ stays: [{ id: null, city: 'makkah' }], base: { stays: [] } }, { stays })).toBeNull();
    const day = { date: new Date('2027-05-02T00:00:00.000Z'), origin: 'ORN' };
    expect(await refusal({ outbound: [{ ...day }], base: { outbound: [] } }, { outbound: [day] })).toBeNull();
    expect(await refusal({ stays: [{ id: null, city: 'medina' }], base: { stays: [] } }, { stays })).not.toBeNull();
  });

  it('does not care about the order of the keys in JSON columns', async () => {
    const terms = { deposit: { unit: 'percent', value: 30 }, steps: [] };
    expect(await refusal({ terms: null, base: { terms: { steps: [], deposit: { value: 30, unit: 'percent' } } } }, { terms })).toBeNull();
  });

  it('never shows or compares a cost for someone who may not see it', async () => {
    const employee = { userId: 'me', rights: [] };
    const stored = { phone: '2', cost: new Prisma.Decimal(1200) };
    expect((await refusal({ phone: '3', base: { phone: '1' } }, stored, employee)).current).toEqual({ phone: '2' });
    expect(await refusal({ cost: 5, base: { cost: 999 } }, stored, employee)).toBeNull();
  });

  it('checks nothing without a base, and only the fields that are sent', async () => {
    expect(await refusal({ phone: '3' }, { phone: '2' })).toBeNull();
    expect(await refusal({ address: 'b', base: { phone: '1', address: 'a' } }, { phone: '2', address: 'a' })).toBeNull();
  });
});

describe('noteEdit', () => {
  it('writes a line only for the fields whose value really changed', async () => {
    const { tx, written } = edits();
    await noteEdit(tx, everything, 'record', { phone: '2', name: 'same', notes: undefined, base: {} }, { phone: '1', name: 'same', notes: 'a' }, { phone: '2', name: 'same', notes: 'b' });
    expect(written).toEqual(['phone']);
  });
});

describe('mergeList', () => {
  const merge = (stored: string[], base: string[], sent: string[]) => mergeList(stored, base, sent, String);

  it('keeps what each person added and removed', () => {
    expect(merge(['VIP', 'blacklist'], ['VIP'], ['VIP', 'regular'])).toEqual(['VIP', 'regular', 'blacklist']);
    expect(merge(['blacklist'], ['VIP'], ['VIP'])).toEqual(['blacklist']);
    expect(merge(['VIP', 'blacklist'], ['VIP'], [])).toEqual(['blacklist']);
  });

  it('gives the same list when the same edit arrives twice', () => {
    const once = merge(['a'], ['a'], ['a', 'b']);
    expect(merge(once, ['a'], ['a', 'b'])).toEqual(once);
  });

  it('takes a changed item from whoever changed it', () => {
    type Note = { id: string; done: boolean };
    const base: Note[] = [{ id: '1', done: false }, { id: '2', done: false }];
    const theirs: Note[] = [{ id: '1', done: true }, { id: '2', done: false }];
    const mine: Note[] = [{ id: '1', done: false }, { id: '2', done: true }];
    expect(mergeList(theirs, base, mine, (note) => note.id)).toEqual([{ id: '1', done: true }, { id: '2', done: true }]);
  });
});
