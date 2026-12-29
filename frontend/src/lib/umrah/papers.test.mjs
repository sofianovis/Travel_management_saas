import assert from "node:assert/strict";
import { test } from "node:test";
import { paperWarnings, vaccineEnd } from "./papers.ts";

const trip = { departure: "2027-02-20", returnDate: "2027-03-06", flight: null };
const papers = (over) => ({
  passportExpiry: null,
  passportRenewing: false,
  passportExpected: null,
  meningitisDate: null,
  meningitisType: null,
  ...over,
});
const kinds = (over, dates = trip) => paperWarnings(papers(over), dates).map(({ kind }) => kind);

test("a vaccine lasts 5 years when conjugate, 3 otherwise", () => {
  assert.equal(vaccineEnd("2026-10-01", "conjugate"), "2031-10-01");
  assert.equal(vaccineEnd("2026-10-01", "polysaccharide"), "2029-10-01");
  assert.equal(vaccineEnd("2026-10-01", null), "2029-10-01");
  assert.equal(vaccineEnd("2026-10-01", ""), "2029-10-01");
  assert.equal(vaccineEnd("2024-02-29", "conjugate"), "2029-02-28");
  assert.equal(vaccineEnd("2024-12-31", null), "2027-12-31");
});

test("the vaccine is judged on the day of landing", () => {
  assert.deepEqual(kinds({ meningitisDate: "2022-02-20", meningitisType: "conjugate" }), []);
  assert.deepEqual(kinds({ meningitisDate: "2022-02-19", meningitisType: "conjugate" }), ["vaccineExpired"]);
  // The same date without the kind on the certificate: three years only.
  assert.deepEqual(kinds({ meningitisDate: "2023-06-01" }), ["vaccineExpired"]);
  assert.deepEqual(kinds({ meningitisDate: "2027-02-10" }), []);
  assert.deepEqual(kinds({ meningitisDate: "2027-02-11" }), ["vaccineRecent"]);
  // A plane that lands the day after leaves one more day.
  const leg = {
    airline: null,
    number: null,
    origin: "ALG",
    destination: "JED",
    date: "2027-02-20",
    departureTime: null,
    arrivalTime: null,
    arrivalDays: 1,
  };
  assert.deepEqual(kinds({ meningitisDate: "2027-02-11" }, { ...trip, flight: { outbound: [leg], return: [leg] } }), []);
});

test("a passport needs six months after the trip", () => {
  assert.deepEqual(kinds({ passportExpiry: "2027-03-05" }), ["passportExpired"]);
  assert.deepEqual(kinds({ passportExpiry: "2027-03-06" }), ["passportSoon"]);
  assert.deepEqual(kinds({ passportExpiry: "2027-09-01" }), ["passportSoon"]);
  assert.deepEqual(kinds({ passportExpiry: "2027-09-02" }), []);
  assert.deepEqual(kinds({ passportExpiry: "2027-03-01" }, { ...trip, returnDate: null }), ["passportSoon"]);
});

test("a passport being renewed: only its successor matters", () => {
  const old = { passportExpiry: "2026-01-01", passportRenewing: true };
  assert.deepEqual(kinds(old), ["renewing"]);
  assert.deepEqual(kinds({ ...old, passportExpected: "2027-02-19" }), ["renewingBy"]);
  assert.deepEqual(kinds({ ...old, passportExpected: "2027-02-20" }), ["renewingLate"]);
  assert.deepEqual(kinds({ ...old, passportExpected: "2027-02-20" }, { departure: null, returnDate: null, flight: null }), ["renewingBy"]);
});

test("nothing is said about what is not known", () => {
  assert.deepEqual(kinds({}), []);
  const undated = { departure: null, returnDate: null, flight: null };
  assert.deepEqual(kinds({ passportExpiry: "2020-01-01", meningitisDate: "2010-01-01" }, undated), []);
});
