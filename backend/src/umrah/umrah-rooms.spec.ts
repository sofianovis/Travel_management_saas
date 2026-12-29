import { freeBeds, isGrown, nextPosition } from './umrah-rooms.js';

const day = (text: string) => new Date(`${text}T00:00:00.000Z`);
const trip = { departure: day('2027-03-01'), returnDate: day('2027-03-15') };

describe('isGrown', () => {
  const at = (dateOfBirth: string | null, kind = 'child_bed') => isGrown({ kind, dateOfBirth: dateOfBirth === null ? null : day(dateOfBirth) }, trip, 12);

  it('counts the age on the return, as prices do', () => {
    expect([at('2015-03-15'), at('2015-03-16'), at('1980-01-01', 'adult')]).toEqual([true, false, true]);
    // The date decides, whatever the price paid.
    expect([at('2020-01-01', 'adult'), at('2000-01-01', 'child_bed')]).toEqual([false, true]);
  });

  it('believes the kind when there is no birth date', () => {
    expect([at(null, 'adult'), at(null, 'child_bed'), at(null, 'infant')]).toEqual([true, false, false]);
  });
});

it('only those who take a bed fill a room', () => {
  const people = (...kinds: string[]) => kinds.map((kind) => ({ kind }));
  expect(freeBeds('quad', people('adult', 'child_bed', 'child_no_bed', 'infant'))).toBe(2);
  expect(freeBeds('double', people('adult', 'adult', 'infant'))).toBe(0);
  expect(freeBeds('single', people('adult', 'adult'))).toBe(-1);
});

it('a new room takes the first place left empty', () => {
  expect([nextPosition([]), nextPosition([1, 2]), nextPosition([3, 1])]).toEqual([1, 3, 2]);
});
