import assert from "node:assert/strict";
import { test } from "node:test";
import { isUsableDay, readAmount, UNFINISHED_DATE, usableDay, westernDigits } from "./typed.ts";

test("thousands parted by a point, a space or a comma", () => {
  for (const typed of [
    "185000",
    "185.000",
    "185 000",
    "185,000",
    "185\u00a0000",
    "185\u202f000",
    "١٨٥٠٠٠",
    "١٨٥٬٠٠٠",
    "۱۸۵ ۰۰۰",
    " 185000 ",
    "\u2068185 000\u2069",
  ])
    assert.equal(readAmount(typed), "185000", typed);
  assert.equal(readAmount("1.250.000"), "1250000");
  assert.equal(readAmount("1 250 000"), "1250000");
});

test("centimes", () => {
  assert.equal(readAmount("1250,5"), "1250.5");
  assert.equal(readAmount("1250.50"), "1250.50");
  assert.equal(readAmount("1.250,50"), "1250.50");
  assert.equal(readAmount("1,250.50"), "1250.50");
  assert.equal(readAmount("1 250,50"), "1250.50");
  assert.equal(readAmount("١٢٥٠٫٥"), "1250.5");
  assert.equal(readAmount("0.5"), "0.5");
});

test("while it is being typed", () => {
  assert.deepEqual(["2", "20", "20.", "20.0", "20.00", "20.000"].map(readAmount), ["2", "20", "20", "20.0", "20.00", "20000"]);
  assert.equal(readAmount(""), "");
});

test("what is not clearly an amount is left for the form to refuse", () => {
  for (const typed of ["12a", "1.234.5", "0.500", "1234.567", "20 00", "1 2345", "-5", "1e5", "1.25.000"]) assert.equal(readAmount(typed), typed);
});

test("reading twice changes nothing", () => {
  for (const typed of ["185.000", "1.250,50", "0.5", "12a", "20."]) assert.equal(readAmount(readAmount(typed)), readAmount(typed));
});

test("digits of a phone or a number of seats", () => {
  assert.equal(westernDigits("٠٥٥٠ ١١ ٢٢"), "0550 11 22");
  assert.equal(westernDigits("abc 12"), "abc 12");
});

test("years from 1900 to 2100", () => {
  assert.ok(isUsableDay("1900-01-01"));
  assert.ok(isUsableDay("2100-12-31"));
  for (const day of ["", "0026-03-05", "0202-03-05", "1899-12-31", "2101-01-01", "20260-03-05", UNFINISHED_DATE]) assert.ok(!isUsableDay(day), day);
});

test("nothing is worked out from a date half typed", () => {
  assert.equal(usableDay("2027-03-05"), "2027-03-05");
  for (const day of ["", UNFINISHED_DATE, "0202-03-05"]) assert.equal(usableDay(day), "");
});
