import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { dateOnly } from '../common/dates.js';
import { money } from '../common/money.js';
import { UmrahTermsDto } from './dto/umrah-terms.dto.js';
import {
  balanceDue,
  bookingTerms,
  daysLeft,
  depositFor,
  describeTerms,
  isClaimable,
  normalizeTerms,
  settleFee,
  stepAt,
  withdrawalTerms,
  type BookingTerms,
  type OfferTerms,
} from './umrah-terms.js';

const percent = (value: number) => ({ unit: 'percent' as const, value });
const amount = (value: number) => ({ unit: 'amount' as const, value });
/** 10 % from the booking, 30 % under 45 days, 50 % under 15 days, everything under 3. */
const STEPS = [{ days: null, ...percent(10) }, { days: 45, ...percent(30) }, { days: 15, ...percent(50) }, { days: 3, ...percent(100) }];
const terms = (over: Partial<BookingTerms> = {}): BookingTerms => ({ deposit: null, balanceDays: null, payments: null, steps: STEPS, base: 'price', claim: 'staying', ...over });
const departure = dateOnly('2027-02-20');

describe('terms as they are stored', () => {
  it('orders the steps from the earliest to the latest', () => {
    const stored = normalizeTerms({ steps: [STEPS[2], STEPS[0], STEPS[3], STEPS[1]] });
    expect(stored).toEqual({ deposit: null, balanceDays: null, payments: null, steps: STEPS });
  });

  it('is null when nothing is in them', () => {
    expect(normalizeTerms(null)).toBeNull();
    expect(normalizeTerms({})).toBeNull();
    expect(normalizeTerms({ deposit: null, balanceDays: null, steps: [] })).toBeNull();
    expect(normalizeTerms({ balanceDays: 0 })).toEqual({ deposit: null, balanceDays: 0, payments: null, steps: [] });
  });

  it('counts payments only when the last one has a date', () => {
    expect(normalizeTerms({ balanceDays: 30, payments: 3 })?.payments).toBe(3);
    expect(normalizeTerms({ deposit: amount(50000), payments: 3 })?.payments).toBeNull();
    expect(normalizeTerms({ payments: 3 })).toBeNull();
  });

  it('reads those written before payments were counted', () => {
    const old = { deposit: null, balanceDays: 30, steps: [], base: 'price', claim: 'never' };
    expect(bookingTerms(old as never, null, { base: 'paid', claim: 'always' })).toEqual({ ...old, payments: null });
  });

  it('a booking keeps its own; without any it follows the programme and the agency of today', () => {
    const programme: OfferTerms = { deposit: amount(50000), balanceDays: 30, payments: 3, steps: [] };
    const today = { base: 'paid', claim: 'never' } as const;
    expect(bookingTerms(null, programme as never, today)).toEqual({ ...programme, ...today });
    expect(bookingTerms(terms() as never, programme as never, today)).toEqual(terms());
    expect(bookingTerms(null, null, today)).toBeNull();
  });
});

describe('the deposit and the balance', () => {
  it('counts a percentage of each price, to the centime', () => {
    expect(depositFor(terms({ deposit: percent(30) }), [200000, 100000.55]).toNumber()).toBe(90000.17);
  });

  it('counts an amount per person, never more than their price', () => {
    expect(depositFor(terms({ deposit: amount(50000) }), [200000, 200000, 15000]).toNumber()).toBe(115000);
  });

  it('is zero without a deposit', () => {
    expect(depositFor(null, [200000]).toNumber()).toBe(0);
    expect(depositFor(terms(), [200000]).toNumber()).toBe(0);
  });

  it('dates the balance from the departure', () => {
    const due = (balanceDays: number | null, leaving: Date | null = departure, bookedOn = '2026-12-01') => balanceDue(terms({ balanceDays }), leaving, bookedOn);
    expect(due(30)).toBe('2027-01-21');
    expect(due(0)).toBe('2027-02-20');
    expect(due(30, null)).toBeNull();
    expect(due(null)).toBeNull();
    // Booked after that day: due at once.
    expect(due(30, departure, '2027-02-01')).toBe('2027-02-01');
  });
});

describe('the step that applies', () => {
  it('counts the days left', () => {
    expect(daysLeft(departure, '2027-02-05')).toBe(15);
    expect(daysLeft(departure, '2027-02-20')).toBe(0);
    expect(daysLeft(departure, '2027-02-25')).toBe(-5);
    expect(daysLeft(null, '2027-02-05')).toBeNull();
  });

  it('is the latest one reached: "less than 15 days" starts at 14', () => {
    const at = (left: number) => stepAt(STEPS, left)?.value;
    expect([200, 45, 44, 15, 14, 3, 2, 0, -5].map(at)).toEqual([10, 10, 30, 30, 50, 50, 100, 100, 100]);
  });

  it('is none before the first one', () => {
    expect(stepAt([STEPS[1]], 60)).toBeNull();
    expect(stepAt([], 1)).toBeNull();
  });
});

describe('what is kept from each pilgrim', () => {
  const booking = (paidAmount: number, cancellationFees = 0) => ({
    pilgrims: [{ id: 'father', price: 200000 }, { id: 'child', price: 100000 }],
    paidAmount,
    cancellationFees,
  });
  const fees = (b: ReturnType<typeof booking>, t: BookingTerms, left: number) =>
    Object.fromEntries(Object.entries(withdrawalTerms(b, t, left)!.fees).map(([id, fee]) => [id, fee.toNumber()]));

  it('a percentage of the price, whatever was paid', () => {
    expect(fees(booking(0), terms(), 10)).toEqual({ father: 100000, child: 50000 });
  });

  it('a percentage of what was paid, shared out by price', () => {
    expect(fees(booking(150000), terms({ base: 'paid' }), 10)).toEqual({ father: 50000, child: 25000 });
    // 30 000 of it was kept from someone who left before.
    expect(fees(booking(180000, 30000), terms({ base: 'paid' }), 10)).toEqual({ father: 50000, child: 25000 });
    expect(fees(booking(0), terms({ base: 'paid' }), 10)).toEqual({ father: 0, child: 0 });
  });

  it('an amount per person, never more than their price', () => {
    expect(fees(booking(0), terms({ steps: [{ days: null, ...amount(150000) }] }), 10)).toEqual({ father: 150000, child: 100000 });
  });

  it('nothing before the first step, and no proposal without steps or a departure', () => {
    expect(fees(booking(0), terms({ steps: [STEPS[1]] }), 60)).toEqual({ father: 0, child: 0 });
    expect(withdrawalTerms(booking(0), terms({ steps: [] }), 10)).toBeNull();
    expect(withdrawalTerms(booking(0), terms(), null)).toBeNull();
    expect(withdrawalTerms(booking(0), null, 10)).toBeNull();
  });
});

describe('settling a withdrawal', () => {
  const settle = (surplus: number, fee: number, claimable: boolean) => {
    const { refund, added } = settleFee(money(surplus), money(fee), claimable);
    return [refund.toNumber(), added.toNumber()];
  };

  it('gives back what is left once the fee is kept', () => {
    expect(settle(200000, 50000, true)).toEqual([150000, 0]);
    expect(settle(50000, 50000, true)).toEqual([0, 0]);
  });

  it('adds the missing part to the bill only when the agency claims it', () => {
    expect(settle(20000, 50000, true)).toEqual([0, 30000]);
    expect(settle(20000, 50000, false)).toEqual([0, 0]);
  });

  it("follows the agency's choice when someone stays, and when nobody does", () => {
    expect((['staying', 'always', 'never'] as const).map((claim) => [isClaimable(claim, true), isClaimable(claim, false)])).toEqual([
      [true, false],
      [true, true],
      [false, false],
    ]);
  });
});

describe('terms sent to the API', () => {
  const problems = (body: object) => {
    const flat = (errors: ReturnType<typeof validateSync>): string[] =>
      errors.flatMap((e) => [...Object.keys(e.constraints ?? {}).map((rule) => `${e.property}:${rule}`), ...flat(e.children ?? [])]);
    return flat(validateSync(plainToInstance(UmrahTermsDto, body)));
  };

  it('accepts whole, partial and empty terms', () => {
    expect(problems({ deposit: percent(30), balanceDays: 30, steps: STEPS })).toEqual([]);
    expect(problems({ deposit: null, balanceDays: null, steps: [] })).toEqual([]);
    expect(problems({})).toEqual([]);
  });

  it('refuses a percentage above 100, but not an amount', () => {
    expect(problems({ deposit: percent(101) })).toEqual(['value:withinPercent']);
    expect(problems({ deposit: amount(50000) })).toEqual([]);
    expect(problems({ steps: [{ days: 15, ...percent(150) }] })).toEqual(['value:withinPercent']);
  });

  it('refuses two steps at the same moment', () => {
    expect(problems({ steps: [{ days: 15, ...percent(10) }, { days: 15, ...percent(20) }] })).toEqual(['steps:arrayUnique']);
    expect(problems({ steps: [percent(10), { days: null, ...percent(20) }] })).toEqual(['steps:arrayUnique']);
  });

  it('refuses days out of bounds, a deposit of nothing and an unknown unit', () => {
    expect(problems({ balanceDays: 366 })).not.toEqual([]);
    expect(problems({ balanceDays: 30, payments: 0 })).not.toEqual([]);
    expect(problems({ balanceDays: 30, payments: 13 })).not.toEqual([]);
    expect(problems({ steps: [{ days: 0, ...percent(10) }] })).not.toEqual([]);
    expect(problems({ deposit: percent(0) })).not.toEqual([]);
    expect(problems({ deposit: { unit: 'euro', value: 10 } })).not.toEqual([]);
    expect(problems({ steps: 'none' })).not.toEqual([]);
  });
});

it('puts the terms in words for the activity log', () => {
  expect(describeTerms({ deposit: amount(50000), balanceDays: 30, payments: 3, steps: STEPS.slice(0, 2) })).toBe(
    'العربون 50000 د.ج، الباقي قبل الذهاب بـ 30 يوم، عدد الدفعات بعد العربون: 3، الانسحاب: يُحتفظ بـ 10%، أقل من 45 يوم: يُحتفظ بـ 30%',
  );
  expect(describeTerms(null)).toBeNull();
});
