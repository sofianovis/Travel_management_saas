import { isSeason, proposedSeason, seasonOf, SEASONS } from './umrah-season.js';

describe('seasonOf', () => {
  // 1448 opened on 31 May 2026 (14 Dhu al-Hijjah 1447), as announced by the Ministry of Hajj and Umrah.
  it.each([
    ['2026-05-30', 1447],
    ['2026-05-31', 1448],
    ['2026-06-16', 1448], // the first day of the Hijri year itself
    ['2027-02-08', 1448], // Ramadan 1448
    ['2027-05-19', 1448],
    ['2027-05-20', 1449],
    ['2024-06-19', 1445],
    ['2024-06-20', 1446],
  ])('%s belongs to season %i', (day, season) => {
    expect(seasonOf(day)).toBe(season);
  });

  it('gives the same days as the migration that filled existing packages', async () => {
    const { readFileSync } = await import('node:fs');
    const sql = readFileSync('prisma/migrations/20270101000000_umrah_offer/migration.sql', 'utf8');
    const rows = [...sql.matchAll(/\((14\d\d), DATE '([\d-]+)'\)/g)];
    expect(rows).toHaveLength(16);
    for (const [, season, day] of rows) {
      const eve = new Date(Date.parse(day) - 86_400_000).toISOString().slice(0, 10);
      expect([seasonOf(eve), seasonOf(day)], day).toEqual([Number(season) - 1, Number(season)]);
    }
  });
});

it('a package without a date takes the season of today', () => {
  vi.useFakeTimers({ now: new Date('2026-12-23T10:00:00Z') });
  expect([proposedSeason(), proposedSeason(null), proposedSeason('2027-07-01')]).toEqual([1448, 1448, 1449]);
  vi.useRealTimers();
});

it('knows a season from a typing error', () => {
  expect([seasonOf('0202-02-20'), SEASONS.min - 1, 1448, SEASONS.max + 1].map(isSeason)).toEqual([false, false, true, false]);
});
