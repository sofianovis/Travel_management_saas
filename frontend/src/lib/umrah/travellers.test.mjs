import assert from "node:assert/strict";
import { test } from "node:test";
import { ageDay, ageOn, isCostMissing, packagePrice, pilgrimCost, proposedKind, takesBed, takesSeat } from "./travellers.ts";

const pkg = {
  priceQuint: null,
  priceQuad: 200000,
  priceTriple: 0,
  priceDouble: 260000,
  priceSingle: null,
  priceChildBed: 170000,
  priceChildNoBed: 120000,
  priceInfant: 30000,
  costFlight: 90000,
  costFlightInfant: 9000,
  costVisa: 30000,
  costHotelQuint: null,
  costHotelQuad: 45000,
  costHotelTriple: null,
  costHotelDouble: 80000,
  costHotelSingle: null,
};

test("a cost is missing without any, or without the hotel others have", () => {
  const missing = (kind, roomType, costs = pkg) => isCostMissing(costs, { kind, roomType });
  assert.equal(missing("adult", "quad"), false);
  assert.equal(missing("adult", "triple"), true);
  assert.equal(missing("child_bed", "triple"), true);
  // No bed, no hotel to pay.
  assert.equal(missing("child_no_bed", "triple"), false);
  const none = Object.fromEntries(Object.keys(pkg).map((key) => [key, null]));
  assert.equal(missing("adult", "quad", none), true);
  assert.equal(missing("infant", "quad", none), false);
  // Only the visa entered: the rest is still to come.
  assert.equal(missing("adult", "quad", { ...none, costVisa: 30000 }), true);
  assert.equal(missing("child_no_bed", "quad", { ...none, costVisa: 30000, costHotelQuad: 45000 }), true);
  // A programme sold without hotel: the flight is the whole cost.
  assert.equal(missing("adult", "quad", { ...none, costFlight: 90000 }), false);
});

test("ages are counted on the day of the return", () => {
  assert.equal(ageOn("2025-03-06", "2027-03-05"), 1);
  assert.equal(ageOn("2025-03-06", "2027-03-06"), 2);
  assert.equal(ageOn("2024-02-29", "2027-02-28"), 2);
  assert.equal(ageOn(null, "2027-02-28"), null);
  assert.equal(ageDay({ departure: "2027-02-20", returnDate: "2027-03-06" }, "2026-12-22"), "2027-03-06");
  assert.equal(ageDay({ departure: "2027-02-20", returnDate: null }, "2026-12-22"), "2027-02-20");
  assert.equal(ageDay({ departure: null, returnDate: null }, "2026-12-22"), "2026-12-22");
});

test("the kind is proposed from the age", () => {
  const kinds = [null, 0, 1, 2, 11, 12, 40].map((age) => proposedKind(age, 12, pkg));
  assert.deepEqual(kinds, ["adult", "infant", "infant", "child_bed", "child_bed", "adult", "adult"]);
  assert.equal(proposedKind(11, 6, pkg), "adult");
  assert.equal(proposedKind(5, 12, { ...pkg, priceChildBed: null }), "child_no_bed");
  assert.equal(proposedKind(5, 12, { ...pkg, priceChildBed: null, priceChildNoBed: null }), "child_bed");
});

test("an adult pays by room; a child and an infant pay the same in every room", () => {
  const price = (kind, roomType) => packagePrice(pkg, { kind, roomType });
  assert.deepEqual(
    ["quint", "quad", "triple", "double"].map((room) => price("adult", room)),
    [null, 200000, null, 260000],
  );
  assert.deepEqual([price("child_bed", "double"), price("child_no_bed", "quad"), price("infant", "quint")], [170000, 120000, 30000]);
});

test("seats, beds and costs", () => {
  const kinds = ["adult", "child_bed", "child_no_bed", "infant"];
  assert.deepEqual(kinds.map(takesSeat), [true, true, true, false]);
  assert.deepEqual(kinds.map(takesBed), [true, true, false, false]);
  assert.deepEqual(
    kinds.map((kind) => pilgrimCost(pkg, { kind, roomType: "quad" })),
    [165000, 165000, 120000, 39000],
  );
  assert.equal(pilgrimCost(pkg, { kind: "adult", roomType: "double" }), 200000);
  // Without the right to see profits, the API leaves the costs out.
  assert.equal(pilgrimCost({}, { kind: "adult", roomType: "quad" }), 0);
});
