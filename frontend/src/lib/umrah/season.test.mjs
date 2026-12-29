import assert from "node:assert/strict";
import { test } from "node:test";
import { isSeason, proposedSeason, seasonOf, seasonYears } from "./season.ts";

test("a season opens on 14 Dhu al-Hijjah, like on the server", () => {
  const days = ["2026-05-30", "2026-05-31", "2026-06-16", "2027-02-08", "2027-05-19", "2027-05-20", "2024-06-19", "2024-06-20"];
  assert.deepEqual(days.map(seasonOf), [1447, 1448, 1448, 1448, 1448, 1449, 1445, 1446]);
});

test("a programme without a date takes today's season", () => {
  assert.equal(proposedSeason("", "2026-12-23"), 1448);
  assert.equal(proposedSeason(null, "2027-07-01"), 1449);
  assert.equal(proposedSeason("2025-07-01", "2026-12-23"), 1447);
});

test("a year being typed is not a season", () => {
  assert.deepEqual([seasonOf("0002-02-20"), 1448, 1448.5, NaN].map(isSeason), [false, true, false, false]);
});

test("the Gregorian years of a season", () => {
  assert.deepEqual(seasonYears(1448), [2026, 2027]);
  assert.deepEqual(seasonYears(1447), [2025, 2026]);
  assert.deepEqual(seasonYears(1460), [2038, 2039]);
});
