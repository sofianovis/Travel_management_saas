import assert from "node:assert/strict";
import { test } from "node:test";
import { earliestVisa, stepOf, visaEndsTooSoon, waitingFor } from "./steps.ts";

const trip = { departure: "2027-02-20", flight: null };
const visa = (over) => ({ steps: { visa: { state: "done", number: "V-1", date: "2027-01-25", by: "سمير", ...over } } });

test("a step without a row was not started", () => {
  assert.deepEqual(stepOf({ steps: {} }, "onpo"), { state: "todo", number: null, date: null, by: null });
  assert.equal(stepOf(visa(), "visa").number, "V-1");
});

test("those to do, sent or refused are still waiting", () => {
  const group = [visa(), visa({ state: "sent" }), visa({ state: "refused" }), { steps: {} }];
  assert.equal(waitingFor(group, "visa"), 3);
  assert.equal(waitingFor(group, "nusuk"), 4);
});

test("a visa lasts 30 days until the group lands", () => {
  assert.equal(earliestVisa(trip), "2027-01-21");
  assert.equal(visaEndsTooSoon(visa({ date: "2027-01-21" }), trip), false);
  assert.equal(visaEndsTooSoon(visa({ date: "2027-01-20" }), trip), true);
  // The plane lands the day after it leaves.
  const flight = { outbound: [{ date: "2027-02-20", arrivalDays: 1 }], return: [] };
  assert.equal(visaEndsTooSoon(visa({ date: "2027-01-21" }), { ...trip, flight }), true);
});

test("nothing is said without a visa, its day or the trip's", () => {
  assert.equal(visaEndsTooSoon(visa({ state: "sent", date: "2026-12-01" }), trip), false);
  assert.equal(visaEndsTooSoon(visa({ date: null }), trip), false);
  assert.equal(visaEndsTooSoon(visa({ date: "2026-12-01" }), { departure: null, flight: null }), false);
  assert.equal(earliestVisa({ departure: null, flight: null }), null);
});
