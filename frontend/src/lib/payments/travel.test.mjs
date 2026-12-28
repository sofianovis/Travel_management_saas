import assert from "node:assert/strict";
import { test } from "node:test";
import { leavesUnpaid, travelOrder } from "./travel.ts";

const TODAY = "2026-12-31";
const booking = (id, date, remaining) => ({ id, date, remaining });

test("urgent is today or tomorrow with money left, over a new year too", () => {
  const urgent = (date, remaining) => leavesUnpaid({ date, remaining }, TODAY);
  assert.deepEqual([urgent(TODAY, 1), urgent("2027-01-01", 0.5), urgent("2027-01-02", 1), urgent(TODAY, 0)], [true, true, false, false]);
});

test("those who owe and leave now come first, then the days in order", () => {
  const list = [
    booking("paid today", TODAY, 0),
    booking("later", "2027-01-03", 900),
    booking("tomorrow", "2027-01-01", 100),
    booking("today", TODAY, 50),
  ];
  assert.deepEqual(
    travelOrder(list, TODAY).map((b) => b.id),
    ["today", "tomorrow", "paid today", "later"],
  );
  assert.equal(list[0].id, "paid today");
});
