import assert from "node:assert/strict";
import { test } from "node:test";
import { askedNow, callOrder, debtGroups, isDueSoon, lastDayToPay, payBeforeProblem } from "./due.ts";

const TODAY = "2027-01-05";
const TRIP = "2027-02-01";

test("asks first for all that is late", () => {
  const next = { dueOn: "2027-03-20", amount: 70000 };
  assert.deepEqual(askedNow({ late: { amount: 40000, since: "2027-02-20" }, next }), { dueOn: "2027-02-20", amount: 40000, late: true });
  assert.deepEqual(askedNow({ late: null, next }), { ...next, late: false });
  assert.equal(askedNow({ late: null, next: null }), null);
});

test("due soon is from today to a week from now", () => {
  assert.deepEqual(
    ["2027-01-04", TODAY, "2027-01-12", "2027-01-13"].map((day) => isDueSoon(day, TODAY)),
    [false, true, true, false],
  );
});

test("each filter counts its own part of a debt", () => {
  const debt = (id, remaining, late, dates) => ({ id, date: null, remaining, late: late && { amount: late, since: "2027-01-01" }, dates });
  const debts = [
    debt("both", 300.3, 100.1, [
      { dueOn: "2027-01-01", amount: 100.1 },
      { dueOn: "2027-01-10", amount: 100.1 },
      { dueOn: "2027-02-10", amount: 100.1 },
    ]),
    debt("soon", 50, null, [{ dueOn: TODAY, amount: 50 }]),
    debt("later", 70, null, [{ dueOn: "2027-06-01", amount: 70 }]),
    debt("no date", 20, null, []),
  ];
  const { all, late, soon } = debtGroups(debts, TODAY);
  assert.deepEqual([all.debts.length, all.amount], [4, 440.3]);
  assert.deepEqual([late.debts.map((d) => d.id), late.amount], [["both"], 100.1]);
  assert.deepEqual([soon.debts.map((d) => d.id), soon.amount], [["both", "soon"], 150.1]);
  assert.deepEqual(debtGroups([], TODAY).late, { debts: [], amount: 0 });
});

test("leaving is a trip today or tomorrow, whatever the last day to pay", () => {
  const debt = (date) => ({ remaining: 12.5, late: null, dates: [], date });
  const debts = ["2027-01-04", TODAY, "2027-01-06", "2027-01-07", null].map(debt);
  const { leaving } = debtGroups(debts, TODAY);
  assert.deepEqual([leaving.debts.map((d) => d.date), leaving.amount], [[TODAY, "2027-01-06"], 25]);
});

test("someone reminded lately comes after the others, for three days", () => {
  const debt = (id, day, at) => ({
    id,
    date: null,
    remaining: 10,
    late: null,
    dates: [{ dueOn: day, amount: 10 }],
    reminded: at && { at, channel: "call", by: null },
  });
  const debts = [
    debt("today", TODAY, "2027-01-05T08:00:00Z"),
    // 00:30 on the 3rd in Algeria.
    debt("two days ago", TODAY, "2027-01-02T23:30:00Z"),
    debt("three days ago", TODAY, "2027-01-02T12:00:00Z"),
    debt("never", "2027-01-06", null),
    debt("not soon", "2027-03-01", null),
  ];
  assert.deepEqual(
    callOrder(debts, TODAY).map((d) => d.id),
    ["three days ago", "never", "today", "two days ago"],
  );
});

test("the travel date is the last day when none was agreed", () => {
  assert.equal(lastDayToPay({ payBefore: "", date: TRIP }), TRIP);
  assert.equal(lastDayToPay({ payBefore: "2027-01-20", date: TRIP }), "2027-01-20");
});

test("refuses a past day, names one after the trip, and leaves what was agreed", () => {
  const problem = (payBefore, date, before = null) => payBeforeProblem({ payBefore, date }, before, TODAY);
  assert.deepEqual([problem("", TRIP), problem(TODAY, TRIP), problem(TRIP, TRIP), problem("2027-09-01", "")], [null, null, null, null]);
  assert.equal(problem("2027-01-04", TRIP), "past");
  assert.equal(problem("2027-02-02", TRIP), "afterTrip");
  assert.equal(problem("2027-01-02", TRIP, { payBefore: "2027-01-02", date: TRIP }), null);
  assert.equal(problem("2027-02-20", "2027-02-10", { payBefore: "2027-02-20", date: TRIP }), null);
  assert.equal(problem("2027-01-25", "2027-01-20", { payBefore: "2027-01-25", date: TRIP }), "afterTrip");
});
