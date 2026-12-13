import { dateOnly, endsBeforeStart, isCalendarDate, today } from './dates.js';

describe('dates', () => {
  it('dateOnly maps YYYY-MM-DD to 00:00 UTC and passes null/undefined through', () => {
    expect(dateOnly('2026-10-04').toISOString()).toBe('2026-10-04T00:00:00.000Z');
    expect(dateOnly(null)).toBeNull();
    expect(dateOnly(undefined)).toBeUndefined();
  });

  it('isCalendarDate refuses impossible days and other formats', () => {
    expect(isCalendarDate('2028-02-29')).toBe(true);
    expect(isCalendarDate('2026-02-29')).toBe(false);
    expect(isCalendarDate('2026-02-31')).toBe(false);
    expect(isCalendarDate('2026-13-01')).toBe(false);
    expect(isCalendarDate('04/10/2026')).toBe(false);
    expect(isCalendarDate('2026-10-04T10:00')).toBe(false);
    expect(isCalendarDate(20261004)).toBe(false);
  });

  it('endsBeforeStart compares days and ignores missing ends', () => {
    expect(endsBeforeStart(dateOnly('2026-10-04'), dateOnly('2026-10-03'))).toBe(true);
    expect(endsBeforeStart(dateOnly('2026-10-04'), dateOnly('2026-10-04'))).toBe(false);
    expect(endsBeforeStart(null, dateOnly('2026-10-03'))).toBe(false);
  });

  it('today is a whole UTC day', () => {
    expect(today().toISOString()).toMatch(/T00:00:00\.000Z$/);
  });
});
