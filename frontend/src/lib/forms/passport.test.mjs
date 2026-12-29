// What a passport reading writes in the customer form (phase 2, piece 1).
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyReading, sameValue, trustedValues } from "./passport.ts";

const reading = {
  passport: { value: "123456789", trust: "verified" },
  passportExpiry: { value: "2030-04-05", trust: "doubtful" },
  dateOfBirth: { value: null, trust: "doubtful" },
  lastNameLatin: { value: "BENALI", trust: "compare" },
  firstNameLatin: { value: "FATIMA ZOHRA", trust: "compare" },
  gender: { value: "female", trust: "compare" },
  nationality: { value: "DZA", trust: "compare" },
};
const read = trustedValues(reading, "Algérienne");
const empty = { passport: "", passportExpiry: "", dateOfBirth: "", lastNameLatin: "", firstNameLatin: "", gender: "male", nationality: "Algérienne" };

test("a doubtful value never reaches the form", () => {
  assert.deepEqual(read, { passport: "123456789", lastNameLatin: "BENALI", firstNameLatin: "FATIMA ZOHRA", gender: "female", nationality: "Algérienne" });
});

test("another country keeps its code", () => {
  assert.equal(trustedValues({ ...reading, nationality: { value: "TUN", trust: "compare" } }, "Algérienne").nationality, "TUN");
});

const newForm = { current: empty, starting: empty, isNew: true, written: {} };

test("a new form is filled, its suggestions included", () => {
  const { changes, written } = applyReading(read, newForm);
  // The nationality already had the right value: nothing to change, but the reading vouches for it.
  assert.deepEqual(changes, { passport: "123456789", lastNameLatin: "BENALI", firstNameLatin: "FATIMA ZOHRA", gender: "female" });
  assert.deepEqual(written, read);
});

test("what someone typed is kept", () => {
  const current = { ...empty, passport: "999", lastNameLatin: "BEN ALI" };
  assert.deepEqual(Object.keys(applyReading(read, { ...newForm, current }).changes), ["firstNameLatin", "gender"]);
});

test("a saved customer keeps every value, the sex included", () => {
  const saved = { ...empty, passport: "111", lastNameLatin: "BENALI", gender: "male" };
  const { changes } = applyReading(read, { current: saved, starting: saved, isNew: false, written: {} });
  assert.deepEqual(changes, { firstNameLatin: "FATIMA ZOHRA" });
});

test("a second photo never leaves the first person's values beside its own", () => {
  const first = applyReading(read, newForm);
  const current = { ...empty, ...first.changes };
  // Another passport, whose names are hidden by a reflection.
  const second = applyReading({ passport: "555", nationality: "TUN" }, { ...newForm, current, written: first.written });
  assert.deepEqual({ ...current, ...second.changes }, { ...empty, passport: "555", nationality: "TUN" });
  // A photo that cannot be read at all: nothing stays from the first.
  const unread = applyReading({}, { ...newForm, current, written: first.written });
  assert.deepEqual({ ...current, ...unread.changes }, empty);
});

test("a correction typed after the first photo survives the second", () => {
  const first = applyReading(read, newForm);
  const current = { ...empty, ...first.changes, lastNameLatin: "BENALLI" };
  const { changes, written } = applyReading({ ...read, passport: "555" }, { ...newForm, current, written: first.written });
  assert.deepEqual(changes, { passport: "555" });
  assert.equal("lastNameLatin" in written, false);
});

test("on a saved customer, a second photo gives back the saved value it had replaced", () => {
  const saved = { ...empty, passport: "111" };
  const current = { ...saved, passport: "123456789" }; // "Replace" was clicked
  const { changes } = applyReading({}, { current, starting: saved, isNew: false, written: { passport: "123456789" } });
  assert.deepEqual(changes, { passport: "111" });
});

test("spaces and capitals make no difference", () => {
  assert.equal(sameValue("Hadj  Said ", "HADJ SAID"), true);
  assert.equal(sameValue("HADJ SAID", "HADJSAID"), false);
});
