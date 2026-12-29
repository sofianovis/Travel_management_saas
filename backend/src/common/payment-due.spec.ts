import { money } from './money.js';
import { byUrgency, dueOf, openPayments, type ExpectedPayment } from './payment-due.js';

const line = (dueOn: string, amount: number, paid = 0): ExpectedPayment => ({ dueOn, amount: money(amount), paid: money(paid) });
const LINES = [line('2027-01-05', 90000, 90000), line('2027-02-20', 70000, 10000), line('2027-03-20', 70000), line('2027-04-20', 70000)];

describe('dueOf', () => {
  const due = (today: string, lines = LINES) => {
    const { late, next } = dueOf(lines, today);
    return [late && `${late.since} ${late.amount}`, next && `${next.dueOn} ${next.amount}`];
  };

  it('is late from the day after, for all the dates missed', () => {
    expect(due('2027-02-20')).toEqual([null, '2027-02-20 60000']);
    expect(due('2027-02-21')).toEqual(['2027-02-20 60000', '2027-03-20 70000']);
    expect(due('2027-05-01')).toEqual(['2027-02-20 200000', null]);
  });

  it('is nothing once all is paid, or without a date', () => {
    expect(due('2027-05-01', [line('2027-01-05', 90000, 90000)])).toEqual([null, null]);
    expect(due('2027-05-01', [])).toEqual([null, null]);
  });
});

it('openPayments keeps what is left of each date', () => {
  expect(openPayments(LINES).map(({ dueOn, amount }) => `${dueOn} ${amount}`)).toEqual(['2027-02-20 60000', '2027-03-20 70000', '2027-04-20 70000']);
});

it('byUrgency puts the oldest date first, then the largest, and those without a date last', () => {
  const debt = (name: string, dueOn: string | null, remaining: number) => ({ name, dates: dueOn ? [{ dueOn }] : [], remaining: money(remaining) });
  const debts = [debt('no date', null, 900), debt('small', '2027-02-01', 100), debt('oldest', '2027-01-01', 50), debt('large', '2027-02-01', 500), debt('no date, larger', null, 1000)];
  expect(debts.sort(byUrgency).map(({ name }) => name)).toEqual(['oldest', 'large', 'small', 'no date, larger', 'no date']);
});
