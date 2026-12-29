import assert from "node:assert/strict";
import { test } from "node:test";
import { chainedArrivals, dateOfDay, hotelNights, linesOf, stayEnd, stayProblems, tripDays } from "./offer.ts";

const trip = { departure: "2027-02-20", returnDate: "2027-03-06" };
const stay = (arrival, nights = null) => ({ arrival, nights });

test("stays that follow each other are fine, with a night on the road too", () => {
  assert.deepEqual(stayProblems(trip, [stay("2027-02-21", 8), stay("2027-03-01", 5)]), []);
  assert.deepEqual(stayProblems(trip, [stay("", 7), stay("2027-03-01"), stay("")]), []);
  assert.deepEqual(stayProblems({ departure: "", returnDate: "" }, [stay("2027-02-20", 7)]), []);
});

test("each stay that does not fit is named", () => {
  assert.deepEqual(stayProblems(trip, [stay("2027-02-19", 3), stay("2027-02-21", 5), stay("2027-02-26", 9)]), [
    { index: 0, problem: "beforeTrip" },
    { index: 1, problem: "overlap" },
    { index: 2, problem: "afterTrip" },
  ]);
  assert.deepEqual(stayProblems(trip, [stay("2027-03-07")]), [{ index: 0, problem: "afterTrip" }]);
  // The undated one in between does not hide the overlap.
  assert.deepEqual(stayProblems(trip, [stay("2027-02-20", 7), stay("", 2), stay("2027-02-25", 2)]), [{ index: 2, problem: "overlap" }]);
});

test("dates one after the other", () => {
  assert.deepEqual(chainedArrivals("2027-02-20", [stay("", 7), stay("", 4), stay("", 3)]), ["2027-02-20", "2027-02-27", "2027-03-03"]);
  // The plane lands the day after: the first date is kept.
  assert.deepEqual(chainedArrivals("2027-02-20", [stay("2027-02-21", 5), stay("2027-02-20", 4)]), ["2027-02-21", "2027-02-26"]);
  // The departure was put off: the old first date is before it.
  assert.deepEqual(chainedArrivals("2027-02-25", [stay("2027-02-20", 5), stay("2027-02-25", 4)]), ["2027-02-25", "2027-03-02"]);
  assert.deepEqual(chainedArrivals("2027-02-20", [stay("", null), stay("2027-02-26", 4), stay("")]), ["2027-02-20", "2027-02-26", "2027-03-02"]);
  assert.deepEqual(chainedArrivals("", [stay("", 5), stay("")]), ["", ""]);
  assert.deepEqual(chainedArrivals("2027-02-20", []), []);
});

test("days and nights", () => {
  assert.equal(tripDays(trip), 15);
  assert.equal(tripDays({ ...trip, returnDate: "" }), null);
  assert.equal(tripDays({ departure: "2027-02-20", returnDate: "2027-02-19" }), null);
  assert.equal(stayEnd(stay("2027-02-26", 5)), "2027-03-03");
  assert.equal(stayEnd(stay("2027-02-26")), "");
  assert.equal(hotelNights([stay("", 7), stay("", 5)]), 12);
  assert.equal(hotelNights([stay("", 7), stay("")]), null);
  assert.equal(hotelNights([]), null);
  assert.equal(dateOfDay("2027-02-27", 3), "2027-03-01");
  assert.equal(dateOfDay(null, 3), "");
});

test("a list is written one line each", () => {
  assert.deepEqual(linesOf(" Visa \n\n  \r\nVol aller-retour"), ["Visa", "Vol aller-retour"]);
});
