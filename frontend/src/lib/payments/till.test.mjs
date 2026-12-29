import assert from "node:assert/strict";
import { test } from "node:test";
import { tillState } from "./till.ts";

const open = (branchId) => ({ shift: { id: "s", branchId }, rule: "warn" });

test("cash is counted in a till open in the entry's branch", () => {
  assert.equal(tillState(open("oran"), "oran"), "open");
  assert.equal(tillState(open(null), null), "open");
  assert.equal(tillState(open("oran"), "setif"), "elsewhere");
  assert.equal(tillState(open("oran"), null), "elsewhere");
});

test("an admin's payment on a booking follows their till", () => {
  assert.equal(tillState(open("oran"), undefined), "open");
});

test("without a till, only agencies that use them are told", () => {
  assert.equal(tillState({ shift: null, rule: "none" }, "oran"), "unused");
  assert.equal(tillState({ shift: null, rule: "warn" }, "oran"), "closed");
  assert.equal(tillState({ shift: null, rule: "refuse" }, undefined), "closed");
});
