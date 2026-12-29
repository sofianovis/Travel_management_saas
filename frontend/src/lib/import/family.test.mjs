import assert from "node:assert/strict";
import { test } from "node:test";
import { comingWith, DEFAULT_RELATION, familyBlocked, payerAmong, relationOf, relationsFor, seenTwice } from "./family.ts";
import { emptyValues } from "./fields.ts";

const person = (id, status) => ({ line: { id }, status });

test("the relations go with the sex on the passport", () => {
  assert.ok(relationsFor("female").includes("زوجة"));
  assert.ok(!relationsFor("female").includes("ابن"));
  assert.ok(!relationsFor("male").includes("أم"));
  assert.equal(relationsFor("").length, 9);
  for (const gender of ["male", "female", ""]) assert.ok(relationsFor(gender).includes(DEFAULT_RELATION));
});

test("a relation that no longer goes with the sex is not kept", () => {
  assert.equal(relationOf("ابن", "male"), "ابن");
  assert.equal(relationOf("ابن", "female"), DEFAULT_RELATION);
  assert.equal(relationOf(undefined, "male"), DEFAULT_RELATION);
});

test("people left out, and the same passport twice, do not go in the booking", () => {
  const lines = [person(1, "ready"), person(2, "skipped"), person(3, "repeated"), person(4, "known"), person(5, "failed")];
  assert.deepEqual(
    comingWith(lines).map(({ line }) => line.id),
    [1, 4, 5],
  );
});

test("the payer is the one chosen, or the only person", () => {
  const two = [person(1, "ready"), person(2, "ready")];
  assert.equal(payerAmong(two, null), null);
  assert.equal(payerAmong(two, 2).line.id, 2);
  assert.equal(payerAmong(two, 7), null); // left out since
  assert.equal(payerAmong([person(3, "ready")], null).line.id, 3);
  assert.equal(payerAmong([], null), null);
});

test("nothing is added before every passport was checked and someone pays", () => {
  assert.equal(familyBlocked([], true), "nobody");
  for (const status of ["reading", "failed", "fix", "similar", "compare", "checking"]) {
    assert.equal(familyBlocked([person(1, "ready"), person(2, status)], true), "check", status);
  }
  const done = [person(1, "ready"), person(2, "known"), person(3, "saved")];
  assert.equal(familyBlocked(done, false), "payer");
  assert.equal(familyBlocked(done, true), null);
});

test("someone with an old and a new passport is seen, until staff say they are two people", () => {
  const read = (id, lastNameLatin, firstNameLatin, dateOfBirth, status = "ready") => ({
    line: { id, values: { ...emptyValues(), lastNameLatin, firstNameLatin, dateOfBirth, passport: `P${id}` } },
    status,
  });
  const none = new Set();
  const karim = read(1, "BEN ALI", "KARIM", "1985-03-12");
  assert.equal(seenTwice([karim, read(2, "Ben-Ali", "Karim", "1985-03-12")], none).line.id, 2);
  assert.equal(seenTwice([karim, read(2, "BEN ALI", "KARIM", "1985-03-12")], new Set([2])), null);
  assert.equal(seenTwice([karim, read(2, "BEN ALI", "KARIM", "2015-03-12")], none), null);
  assert.equal(seenTwice([karim, read(2, "BEN ALI", "SAMI", "1985-03-12")], none), null);
  const known = read(2, "BEN ALI", "KARIM", "1985-03-12", "known");
  assert.equal(seenTwice([karim, known], none).line.id, 1); // the one without a file
  assert.equal(seenTwice([known, read(3, "BEN ALI", "KARIM", "1985-03-12")], none).line.id, 3);
  assert.equal(seenTwice([known, read(3, "BEN ALI", "KARIM", "1985-03-12", "known")], none), null);
  assert.equal(seenTwice([read(1, "", "", ""), read(2, "", "", "")], none), null);
});
