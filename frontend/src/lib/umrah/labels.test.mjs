import assert from "node:assert/strict";
import { test } from "node:test";
import { LABEL_DEFAULTS, LABEL_SHEETS, labelHotels, labelPages, labelsPerSheet } from "./labels.ts";

test("each sheet of labels fits on an A4 page, and nearly fills it", () => {
  for (const { width, height, columns, rows } of Object.values(LABEL_SHEETS)) {
    assert.equal(width * columns, 210);
    assert.ok(height * rows <= 297 && height * rows >= 296);
  }
  assert.deepEqual(Object.keys(LABEL_SHEETS).map(labelsPerSheet), [4, 8, 24]);
});

test("a person's labels follow each other, after the stickers already used", () => {
  assert.deepEqual(labelPages(["a", "b"], { sheet: "four", copies: 2, used: 0 }), [["a", "a", "b", "b"]]);
  assert.deepEqual(labelPages(["a", "b"], { sheet: "four", copies: 2, used: 3 }), [
    [null, null, null, "a"],
    ["a", "b", "b"],
  ]);
  assert.deepEqual(labelPages([], { sheet: "four", copies: 2, used: 3 }), []);
  const people = Array.from({ length: 50 }, (_, i) => i);
  assert.equal(labelPages(people, LABEL_DEFAULTS.luggage).length, 13);
  assert.equal(labelPages(people, LABEL_DEFAULTS.zamzam).length, 3);
});

test("a hotel's room number, or none until it is given", () => {
  const stay = (id, hotel) => ({ id, hotel, city: "makkah", otherCity: null });
  const room = (stayId, number, ...pilgrimIds) => ({ stayId, number, pilgrimIds });
  const pkg = {
    stays: [stay("s1", "A"), stay("s2", null), stay("s3", "B"), stay("s4", "C")],
    rooms: [room("s1", "101", "other"), room("s1", "102", "me", "friend"), room("s3", null, "me")],
  };
  assert.deepEqual(
    labelHotels(pkg, "me").map(({ stay, room }) => [stay.hotel, room]),
    [
      ["A", "102"],
      ["B", null],
      ["C", null],
    ],
  );
});
