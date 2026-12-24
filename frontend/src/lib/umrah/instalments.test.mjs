import assert from "node:assert/strict";
import { test } from "node:test";
import { addMonths } from "../format.ts";
import { askedNow, isPastLastDay, openPayments, propose, readRows, toRows } from "./instalments.ts";

// The same examples as the API's tests (backend: umrah-instalments.spec.ts).
const proposal = (over = {}) =>
  propose({ left: 210000, now: 0, count: 3, from: "2027-01-05", until: "2027-04-20", ...over }).map(({ dueOn, amount }) => `${dueOn} ${amount}`);

test("a month earlier keeps the day, or takes the last one of a shorter month", () => {
  assert.equal(addMonths("2027-04-20", -2), "2027-02-20");
  assert.equal(addMonths("2027-03-31", -1), "2027-02-28");
  assert.equal(addMonths("2028-03-31", -1), "2028-02-29");
  assert.equal(addMonths("2027-01-31", -2), "2026-11-30");
  assert.equal(addMonths("2026-12-15", 1), "2027-01-15");
});

test("proposes one payment a month, the last one on the balance date", () => {
  assert.deepEqual(proposal(), ["2027-02-20 70000", "2027-03-20 70000", "2027-04-20 70000"]);
  assert.deepEqual(proposal({ count: 1 }), ["2027-04-20 210000"]);
});

test("asks today for what is missing from the deposit", () => {
  assert.deepEqual(proposal({ left: 250000, now: 40000 }), ["2027-01-05 40000", "2027-02-20 70000", "2027-03-20 70000", "2027-04-20 70000"]);
  assert.deepEqual(proposal({ left: 30000, now: 40000 }), ["2027-01-05 30000"]);
});

test("rounds to thousands, the last one takes the rest", () => {
  assert.deepEqual(proposal({ left: 200000 }), ["2027-02-20 67000", "2027-03-20 67000", "2027-04-20 66000"]);
  assert.deepEqual(proposal({ left: 100000.5, count: 2 }), ["2027-03-20 51000", "2027-04-20 49000.5"]);
  assert.deepEqual(proposal({ left: 1500 }), ["2027-02-20 1000", "2027-03-20 500"]);
});

test("has fewer payments when time is short, never one in the first week", () => {
  assert.equal(proposal({ count: 12 }).length, 4);
  assert.deepEqual(proposal({ from: "2027-03-13" }), ["2027-03-20 105000", "2027-04-20 105000"]);
  assert.deepEqual(proposal({ from: "2027-03-14" }), ["2027-04-20 210000"]);
});

test("asks for everything at once on the balance date, and proposes nothing without one", () => {
  assert.deepEqual(proposal({ from: "2027-04-20", now: 60000 }), ["2027-04-20 210000"]);
  assert.deepEqual(proposal({ until: "" }), []);
  assert.deepEqual(proposal({ left: 0 }), []);
});

const RULES = { left: 210000, today: "2027-01-05", lastDay: "2027-04-20", agreed: [], mayExtend: false };
const rows = (...lines) => lines.map(([dueOn, amount = ""]) => ({ dueOn, amount }));

test("the last line takes the rest, whatever was typed on it", () => {
  const read = readRows(rows(["2027-02-01", "110000"], ["2027-04-20", "5"]), RULES);
  assert.deepEqual(read, {
    lines: [
      { dueOn: "2027-02-01", amount: 110000 },
      { dueOn: "2027-04-20", amount: 100000 },
    ],
    rest: 100000,
    problems: [null, null],
    valid: true,
  });
  assert.equal(readRows(rows(["2027-02-01", "0.1"], ["2027-03-01", "0.2"], ["2027-04-20"]), { ...RULES, left: 1 }).rest, 0.7);
  // Nothing left for it.
  assert.equal(readRows(rows(["2027-02-01", "210000"], ["2027-04-20"]), RULES).valid, false);
});

test("says what the API would refuse", () => {
  const problems = (over, ...lines) => readRows(rows(...lines), { ...RULES, ...over }).problems;
  assert.deepEqual(problems({}, ["", "10"], ["2027-01-04"]), ["date", "past"]);
  assert.deepEqual(problems({}, ["2027-02-01", "1.234"], ["2027-02-01"]), ["amount", "sameDay"]);
  assert.deepEqual(problems({}, ["2027-02-01", "-5"], ["2027-04-21"]), ["amount", "tooLate"]);
  assert.deepEqual(problems({ mayExtend: true }, ["2027-04-21"]), [null]);
  assert.deepEqual(problems({ lastDay: "" }, ["2029-01-01"]), [null]);
  // Days already agreed can stay.
  assert.deepEqual(problems({ agreed: ["2027-01-01", "2027-05-01"] }, ["2027-01-01", "10"], ["2027-05-01"]), [null, null]);
});

test("a date after the last day is told from one already agreed", () => {
  assert.equal(isPastLastDay("2027-05-01", { lastDay: "2027-04-20", agreed: [] }), true);
  assert.equal(isPastLastDay("2027-05-01", { lastDay: "2027-04-20", agreed: ["2027-05-01"] }), false);
  assert.equal(isPastLastDay("2027-05-01", { lastDay: "", agreed: [] }), false);
});

test("starts typing from what is left of each instalment", () => {
  const open = openPayments([
    { dueOn: "2027-01-05", amount: 90000, paid: 90000 },
    { dueOn: "2027-02-20", amount: 70000, paid: 30000.5 },
    { dueOn: "2027-04-20", amount: 70000, paid: 0 },
  ]);
  assert.deepEqual(open, [
    { dueOn: "2027-02-20", amount: 39999.5 },
    { dueOn: "2027-04-20", amount: 70000 },
  ]);
  assert.deepEqual(toRows(open)[0], { dueOn: "2027-02-20", amount: "39999.5" });
  assert.deepEqual(toRows([]), [{ dueOn: "", amount: "" }]);
});

test("asks first for all that is late", () => {
  const next = { dueOn: "2027-03-20", amount: 70000 };
  assert.deepEqual(askedNow({ late: { amount: 40000, since: "2027-02-20" }, next }), { dueOn: "2027-02-20", amount: 40000, late: true });
  assert.deepEqual(askedNow({ late: null, next }), { ...next, late: false });
  assert.equal(askedNow({ late: null, next: null }), null);
});
