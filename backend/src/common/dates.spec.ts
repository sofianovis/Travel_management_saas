import { businessDate, dateOnly, endsBeforeStart, isCalendarDate, today } from './dates.js';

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

  it('isCalendarDate refuses the years nobody means', () => {
    expect(isCalendarDate('0026-03-05')).toBe(false);
    expect(isCalendarDate('1899-12-31')).toBe(false);
    expect(isCalendarDate('1900-01-01')).toBe(true);
    expect(isCalendarDate('2100-12-31')).toBe(true);
    expect(isCalendarDate('2101-01-01')).toBe(false);
    expect(isCalendarDate('2206-10-04')).toBe(false);
  });

  it('endsBeforeStart compares days and ignores missing ends', () => {
    expect(endsBeforeStart(dateOnly('2026-10-04'), dateOnly('2026-10-03'))).toBe(true);
    expect(endsBeforeStart(dateOnly('2026-10-04'), dateOnly('2026-10-04'))).toBe(false);
    expect(endsBeforeStart(null, dateOnly('2026-10-03'))).toBe(false);
  });

  it("business date is Algeria's day (UTC+1), not UTC's", () => {
    expect(businessDate(new Date('2026-12-13T23:30:00Z'))).toBe('2026-12-14'); // 00:30 in Algiers
    expect(businessDate(new Date('2026-12-13T22:59:00Z'))).toBe('2026-12-13'); // 23:59 in Algiers
    expect(businessDate(new Date('2026-07-01T23:10:00Z'))).toBe('2026-07-02'); // no summer time
  });

  it('today is a whole UTC day', () => {
    expect(today().toISOString()).toMatch(/T00:00:00\.000Z$/);
  });
});
