import { voidProblem, type VoidableEntry, type Voider } from './void-rules.js';

const payment: VoidableEntry = { source: 'booking', type: 'income', status: 'confirmed', createdById: 'u1', branchId: 'b1', shift: { status: 'OPEN' } };
const author: Voider = { userId: 'u1', rights: [], branch: 'b1' };
const colleague: Voider = { ...author, userId: 'u2' };
const manager: Voider = { userId: 'm1', rights: ['payment.cancel', 'journal.all'], branch: 'b1' };
const admin: Voider = { userId: 'a1', rights: ['payment.cancel', 'journal.all', 'entry.void'], branch: undefined };
const closed = { shift: { status: 'CLOSED' } };

describe('voidProblem (decided 2026-12-27)', () => {
  it.each<[string, Partial<VoidableEntry>, Voider, ReturnType<typeof voidProblem>]>([
    ['the author, while their till is open', {}, author, null],
    ['the author, once it is closed', closed, author, 'payment.cancel'],
    ['the author, when it went in no till', { shift: null }, author, 'payment.cancel'],
    ['a colleague', {}, colleague, 'payment.cancel'],
    ['a manager, open till', {}, manager, null],
    ['a manager, closed till', closed, manager, null],
    ['a manager of another branch', closed, { ...manager, branch: 'b2' }, 'payment.cancel'],
    ['an admin, any branch', closed, admin, null],
    ['a refund', { type: 'expense' }, manager, 'refund'],
    ['a payment cancelled already', { status: 'voided' }, manager, 'final'],
    ['a cheque that bounced', { status: 'bounced' }, manager, 'final'],
    ['an Umrah payment, the same', { source: 'umrah' }, author, null],
    ['a manual entry, by its author without the right', { source: 'manual' }, author, 'entry.void'],
    ['a manual entry, by a manager without the right', { source: 'manual' }, manager, 'entry.void'],
    ['a manual entry, by an admin', { source: 'manual' }, admin, null],
    ['a manual expense, by an admin', { source: 'manual', type: 'expense' }, admin, null],
    ['a manual entry of a closed till', { source: 'manual', ...closed }, admin, 'closedTill'],
    ['a manual entry without a till', { source: 'manual', shift: null }, admin, null],
  ])('%s', (_label, entry, who, expected) => {
    expect(voidProblem({ ...payment, ...entry }, who)).toBe(expected);
  });
});
