import { dateOnly } from '../common/dates.js';
import { dayProblem, hasHaram, stayProblem, tripDays } from './umrah-offer.js';

const trip = { departure: dateOnly('2027-02-20'), returnDate: dateOnly('2027-03-06') };
const stay = (arrival: string | null, nights: number | null = null) => ({ arrival: dateOnly(arrival), nights });

describe('stayProblem', () => {
  it('accepts stays that follow each other inside the trip, a night on the road included', () => {
    expect(stayProblem(trip, [stay('2027-02-21', 8), stay('2027-03-01', 5)])).toBeNull();
    expect(stayProblem(trip, [stay('2027-02-20', 7), stay('2027-03-01', 5)])).toBeNull();
    expect(stayProblem(trip, [stay('2027-02-20', 7), stay('2027-02-27', 4), stay('2027-03-03', 3)])).toBeNull();
  });

  it('skips what is not known yet', () => {
    expect(stayProblem({}, [stay('2027-02-20', 7)])).toBeNull();
    expect(stayProblem(trip, [stay(null, 7), stay(null), stay('2027-03-01')])).toBeNull();
    expect(stayProblem(trip, [])).toBeNull();
  });

  it('names the stay that contradicts the trip or the one before it', () => {
    expect(stayProblem(trip, [stay('2027-02-19', 7)])).toMatch(/الفندق 1.*قبل تاريخ الذهاب/);
    expect(stayProblem(trip, [stay('2027-02-20', 7), stay('2027-02-26', 5)])).toMatch(/الفندق 2.*الإقامة السابقة/);
    expect(stayProblem(trip, [stay('2027-02-20', 7), stay('2027-02-27', 8)])).toMatch(/الفندق 2.*بعد تاريخ العودة/);
    expect(stayProblem(trip, [stay('2027-03-07')])).toMatch(/بعد تاريخ العودة/);
    // The undated one in between does not hide the overlap.
    expect(stayProblem(trip, [stay('2027-02-20', 7), stay(null, 2), stay('2027-02-25', 2)])).toMatch(/الفندق 3/);
  });
});

describe('days of the programme', () => {
  it('counts the departure and the return', () => {
    expect(tripDays(trip)).toBe(15);
    expect(tripDays({ departure: trip.departure })).toBeNull();
  });

  it('refuses a day after the return only', () => {
    expect(dayProblem(trip, [{ day: 1 }, { day: 15 }])).toBeNull();
    expect(dayProblem(trip, [{ day: 16 }, { day: 2 }])).toMatch(/اليوم 16.*15/);
    expect(dayProblem({}, [{ day: 40 }])).toBeNull();
    expect(dayProblem(trip, [])).toBeNull();
  });
});

it('only the two holy cities have a distance to the Haram', () => {
  expect(['makkah', 'madinah', 'jeddah', 'other'].map(hasHaram)).toEqual([true, true, false, false]);
});
