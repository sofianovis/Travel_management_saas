import { addMonths, dateOnly } from '../common/dates.js';
import { money } from '../common/money.js';
import { dueOf, planToStore, propose, scheduleOf, type Instalment, type InstalmentState, type Schedule, type StoredInstalment } from './umrah-instalments.js';

const BOOKED = '2027-01-05';
const BALANCE = '2027-04-20';

/** "2027-01-05 90000" lines, easier to read than objects. */
const text = (lines: readonly Instalment[]) => lines.map(({ dueOn, amount }) => `${dueOn} ${amount}`);
const paidText = (lines: readonly InstalmentState[]) => lines.map(({ dueOn, amount, paid }) => `${dueOn} ${paid}/${amount}`);
const line = (dueOn: string, amount: number) => ({ dueOn, amount: money(amount) });
const stored = (dueOn: string, amount: number, withBalance = false): StoredInstalment => ({ dueOn: dateOnly(dueOn), amount: money(amount), withBalance });

describe('a month earlier or later', () => {
  it('keeps the day, or takes the last one of a shorter month', () => {
    expect(addMonths('2027-04-20', -2)).toBe('2027-02-20');
    expect(addMonths('2027-03-31', -1)).toBe('2027-02-28');
    expect(addMonths('2028-03-31', -1)).toBe('2028-02-29');
    expect(addMonths('2027-01-31', -2)).toBe('2026-11-30');
    expect(addMonths('2026-12-15', 1)).toBe('2027-01-15');
    expect(addMonths('2027-05-31', 0)).toBe('2027-05-31');
  });
});

describe('the proposal', () => {
  const proposal = (over: Partial<Parameters<typeof propose>[0]> = {}) =>
    text(propose({ left: 210000, now: 0, count: 3, from: BOOKED, until: BALANCE, ...over }));

  it('is one payment a month, the last one on the balance date', () => {
    expect(proposal()).toEqual(['2027-02-20 70000', '2027-03-20 70000', '2027-04-20 70000']);
    expect(proposal({ count: 1 })).toEqual(['2027-04-20 210000']);
    expect(proposal({ count: null })).toEqual(['2027-04-20 210000']);
  });

  it('asks today for what is missing from the deposit', () => {
    expect(proposal({ left: 250000, now: 40000 })).toEqual(['2027-01-05 40000', '2027-02-20 70000', '2027-03-20 70000', '2027-04-20 70000']);
    // Never more than what is left.
    expect(proposal({ left: 30000, now: 40000 })).toEqual(['2027-01-05 30000']);
  });

  it('rounds to thousands, the last one takes the rest', () => {
    expect(proposal({ left: 200000 })).toEqual(['2027-02-20 67000', '2027-03-20 67000', '2027-04-20 66000']);
    expect(proposal({ left: 100000.5, count: 2 })).toEqual(['2027-03-20 51000', '2027-04-20 49000.5']);
    expect(proposal({ left: 1500 })).toEqual(['2027-02-20 1000', '2027-03-20 500']);
  });

  it('has fewer payments when time is short, never one in the first week', () => {
    expect(proposal({ count: 12 }).length).toBe(4);
    expect(proposal({ from: '2027-03-13' })).toEqual(['2027-03-20 105000', '2027-04-20 105000']);
    expect(proposal({ from: '2027-03-14' })).toEqual(['2027-04-20 210000']);
  });

  it('is all due at once when the balance date is today, and nothing without one', () => {
    expect(proposal({ from: BALANCE, now: 60000 })).toEqual(['2027-04-20 210000']);
    expect(proposal({ until: null, now: 60000 })).toEqual([]);
  });
});

describe('the instalments today', () => {
  const PLAN = [stored(BOOKED, 90000), stored('2027-02-20', 70000), stored('2027-03-20', 70000), stored(BALANCE, 70000, true)];
  const schedule = (over: Partial<Schedule> = {}) =>
    scheduleOf({ stored: PLAN, total: money(300000), paid: 0, deposit: money(90000), bookedOn: BOOKED, balance: BALANCE, ...over });

  it('settles the oldest first', () => {
    expect(paidText(schedule({ paid: 120000 }))).toEqual(['2027-01-05 90000/90000', '2027-02-20 30000/70000', '2027-03-20 0/70000', '2027-04-20 0/70000']);
    expect(paidText(schedule({ paid: 300000 })).at(-1)).toBe('2027-04-20 70000/70000');
  });

  it('gives a change of price to the last one, and takes a lower one from the end', () => {
    expect(text(schedule({ total: money(320000) })).at(-1)).toBe('2027-04-20 90000');
    expect(text(schedule({ total: money(280000) })).at(-1)).toBe('2027-04-20 50000');
    expect(text(schedule({ total: money(200000) }))).toEqual(['2027-01-05 90000', '2027-02-20 70000', '2027-03-20 40000']);
    expect(schedule({ total: money(0) })).toEqual([]);
  });

  it('follows the balance date when the departure moves, and brings the others before it', () => {
    expect(text(schedule({ balance: '2027-05-02' })).at(-1)).toBe('2027-05-02 70000');
    expect(text(schedule({ balance: '2027-03-10' }))).toEqual(['2027-01-05 90000', '2027-02-20 70000', '2027-03-10 140000']);
    // No date any more: the one agreed stays.
    expect(text(schedule({ balance: null })).at(-1)).toBe('2027-04-20 70000');
  });

  it('keeps a later day that a manager accepted', () => {
    const plan = [stored(BOOKED, 90000), stored('2027-05-15', 210000)];
    expect(text(schedule({ stored: plan }))).toEqual(['2027-01-05 90000', '2027-05-15 210000']);
  });

  it('without a plan: the deposit when booking, the rest on the balance date', () => {
    expect(text(schedule({ stored: [] }))).toEqual(['2027-01-05 90000', '2027-04-20 210000']);
    expect(schedule({ stored: [], balance: null })).toEqual([]);
  });
});

describe('late, and next', () => {
  const lines = scheduleOf({
    stored: [stored(BOOKED, 90000), stored('2027-02-20', 70000), stored('2027-03-20', 70000), stored(BALANCE, 70000, true)],
    total: money(300000), paid: 100000, deposit: money(90000), bookedOn: BOOKED, balance: BALANCE,
  });
  const due = (today: string) => {
    const { late, next } = dueOf(lines, today);
    return [late && `${late.since} ${late.amount}`, next && `${next.dueOn} ${next.amount}`];
  };

  it('is late from the day after', () => {
    expect(due('2027-02-20')).toEqual([null, '2027-02-20 60000']);
    expect(due('2027-02-21')).toEqual(['2027-02-20 60000', '2027-03-20 70000']);
    expect(due('2027-05-01')).toEqual(['2027-02-20 200000', null]);
  });

  it('is nothing once all is paid', () => {
    expect(dueOf([], BOOKED)).toEqual({ late: null, next: null });
  });
});

describe('a new plan', () => {
  const current: InstalmentState[] = [
    { ...line(BOOKED, 90000), paid: money(90000) },
    { ...line('2027-02-20', 70000), paid: money(30000) },
    { ...line(BALANCE, 140000), paid: money(0) },
  ];
  const save = (plan: Instalment[]) => planToStore(current, plan, BALANCE);
  const after = (plan: Instalment[]) =>
    paidText(scheduleOf({ stored: save(plan), total: money(300000), paid: 120000, deposit: money(90000), bookedOn: BOOKED, balance: BALANCE }));

  it('keeps what is paid and dates the rest', () => {
    expect(after([line('2027-03-10', 40000), line(BALANCE, 140000)])).toEqual([
      '2027-01-05 90000/90000', '2027-02-20 30000/30000', '2027-03-10 0/40000', '2027-04-20 0/140000',
    ]);
    // On a day already there, they are one line again.
    expect(after([line('2027-02-20', 40000), line(BALANCE, 140000)])[1]).toBe('2027-02-20 30000/70000');
  });

  it('never lets money paid ahead settle the wrong line', () => {
    expect(after([line('2027-02-10', 180000)])).toEqual(['2027-01-05 90000/90000', '2027-02-10 30000/210000']);
  });

  it('marks the last one when it is on the balance date', () => {
    expect(save([line(BALANCE, 180000)]).map((l) => l.withBalance)).toEqual([false, false, true]);
    expect(save([line('2027-04-01', 180000)]).some((l) => l.withBalance)).toBe(false);
    expect(save([line(BALANCE, 100000), line('2027-05-01', 80000)]).some((l) => l.withBalance)).toBe(false);
  });
});
