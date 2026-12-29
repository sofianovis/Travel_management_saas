import assert from "node:assert/strict";
import { test } from "node:test";
import { editOf, isEmpty, keepMine, keepTheirs } from "./edit.ts";

const record = {
  firstName: null,
  name: "كريم بن علي",
  phone: "0550",
  email: null,
  tags: ["VIP"],
  passport: "A1",
  passportExpiry: "2030-01-01",
  amount: 1500,
};
const form = {
  firstName: "كريم",
  name: "كريم بن علي",
  phone: "0550",
  email: "",
  tags: ["VIP"],
  passport: "A1",
  passportExpiry: "2030-01-01",
  amount: 1500,
};
const together = [
  ["firstName", "name"],
  ["passport", "passportExpiry"],
];

test("only what was changed is sent, with what the record held", () => {
  assert.deepEqual(editOf(form, { ...form, phone: "0661" }, record, together), { changes: { phone: "0661" }, base: { phone: "0550" }, together });
});

test("nothing changed, or only what the form filled in by itself: nothing to send", () => {
  assert.ok(isEmpty(editOf(form, { ...form }, record, together)));
  assert.ok(isEmpty(editOf({ a: null }, { a: "" }, {})));
});

test("a field the form left out for the record as it was is compared with the record", () => {
  // Paid in full, "pay before" is hidden; the price goes up, it shows, and is emptied.
  const edit = editOf({ amount: 100 }, { amount: 150, payBefore: "" }, { amount: 100, payBefore: "2026-11-01" });
  assert.deepEqual(edit.changes, { amount: 150, payBefore: "" });
  assert.deepEqual(edit.base, { amount: 100, payBefore: "2026-11-01" });
  assert.deepEqual(editOf({ amount: 100 }, { amount: 150, payBefore: "2026-11-01" }, { amount: 100, payBefore: "2026-11-01" }).changes, {
    amount: 150,
  });
});

test("the base is the record's own value, not the form's", () => {
  // The first name shown was cut from the full name: the record has none.
  const edit = editOf(form, { ...form, firstName: "سمير", name: "سمير بن علي" }, record, together);
  assert.deepEqual(edit.base, { firstName: null, name: "كريم بن علي" });
});

test("fields that go together are sent together; one the form does not send stays out", () => {
  const edit = editOf(form, { ...form, passport: "B2" }, record, together);
  assert.deepEqual(edit.changes, { passport: "B2", passportExpiry: "2030-01-01" });
  assert.deepEqual(Object.keys(editOf(form, { ...form, passport: "B2", passportExpiry: undefined }, record, together).changes), ["passport"]);
});

test("keeping mine goes over the value that was shown, and only it", () => {
  const edit = keepMine(editOf(form, { ...form, phone: "0661", amount: 10 }, record), ["phone"], { phone: "0770", amount: 99 });
  assert.deepEqual(edit.changes, { phone: "0661", amount: 10 });
  assert.deepEqual(edit.base, { phone: "0770", amount: 1500 });
});

test("keeping theirs gives up the field and those that go with it; the rest is still sent", () => {
  const edit = editOf(form, { ...form, passport: "B2", phone: "0661" }, record, together);
  assert.deepEqual(keepTheirs(edit, ["passport"]).changes, { phone: "0661" });
  assert.deepEqual(keepTheirs(edit, ["passport"]).base, { phone: "0550" });
  assert.ok(isEmpty(keepTheirs(edit, ["passportExpiry", "phone"])));
});
