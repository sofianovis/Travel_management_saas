import assert from "node:assert/strict";
import { test } from "node:test";
import { PILGRIM_DOCUMENTS } from "../api/values.ts";
import { askedFor, documentChecks, isComplete } from "./documents.ts";

const trip = { departure: "2027-02-20", returnDate: "2027-03-06", flight: null };
let id = 0;
/** Someone whose papers are all there. */
const pilgrim = (over) => ({
  id: `p${++id}`,
  bookingId: "b1",
  name: `Person ${id}`,
  nameLatin: null,
  gender: "male",
  dateOfBirth: "1980-01-01",
  kind: "adult",
  mahramId: null,
  mahramRelation: null,
  mahramNote: null,
  familyId: null,
  familyRelation: null,
  passport: "109876543",
  passportIssue: "2021-05-01",
  passportExpiry: "2031-05-01",
  passportRenewing: false,
  passportExpected: null,
  meningitisDate: "2026-10-01",
  meningitisType: "conjugate",
  scans: { photo: "2026-11-01T10:00:00.000Z", passport: "2026-11-01T10:00:00.000Z", vaccine: "2026-11-01T10:00:00.000Z" },
  contractSignedAt: "2026-12-01T10:00:00.000Z",
  parentalConsentAt: null,
  ...over,
});
const EMPTY = {
  passport: null,
  passportIssue: null,
  passportExpiry: null,
  meningitisDate: null,
  scans: { photo: null, passport: null, vaccine: null },
  contractSignedAt: null,
};
const checks = (person, everyone = [person], asked = PILGRIM_DOCUMENTS) => documentChecks(person, trip, everyone, asked);
/** What does not count, as "document" or "document:reason". */
const gaps = (...args) =>
  checks(...args)
    .filter(({ state }) => state !== "ready")
    .map(({ document, reason }) => (reason ? `${document}:${reason}` : document));

test("a file with every paper is complete", () => {
  assert.deepEqual(gaps(pilgrim()), []);
  assert.ok(isComplete(checks(pilgrim())));
});

test("only what the agency asks for is counted, in the order of the list", () => {
  assert.deepEqual(gaps(pilgrim(EMPTY)), ["passport", "passport_scan", "passport_validity", "photo", "vaccine", "vaccine_scan", "contract"]);
  assert.deepEqual(gaps(pilgrim(EMPTY), undefined, ["photo", "contract"]), ["photo", "contract"]);
  assert.ok(isComplete(checks(pilgrim(EMPTY), undefined, [])));
});

test("a paper that does not suit the trip does not count", () => {
  assert.deepEqual(gaps(pilgrim({ passportExpiry: "2027-08-01" })), ["passport_validity:passportSoon"]);
  assert.deepEqual(gaps(pilgrim({ passportExpiry: "2027-01-01" })), ["passport_validity:passportExpired"]);
  assert.deepEqual(gaps(pilgrim({ meningitisDate: "2027-02-15" }), undefined, ["vaccine"]), ["vaccine:vaccineRecent"]);
  assert.deepEqual(gaps(pilgrim({ meningitisDate: "2020-02-15" })), ["vaccine:vaccineExpired"]);
});

test("while a passport is renewed, the old one does not count", () => {
  const renewing = { passportRenewing: true, passportExpected: "2027-01-10" };
  const all = ["passport:renewingBy", "passport_scan:renewingBy", "passport_validity:renewingBy"];
  assert.deepEqual(gaps(pilgrim(renewing)), all);
  // Its number is awaited, not forgotten; the scan was never given.
  assert.deepEqual(gaps(pilgrim({ ...EMPTY, ...renewing }), undefined, ["passport", "passport_scan", "passport_validity"]), [
    "passport:renewingBy",
    "passport_scan",
    "passport_validity:renewingBy",
  ]);
});

test("a scan older than the paper shows another one", () => {
  assert.deepEqual(gaps(pilgrim({ passportIssue: "2026-11-02" })), ["passport_scan:oldPassportScan"]);
  assert.deepEqual(gaps(pilgrim({ passportIssue: "2026-11-01" })), []);
  assert.deepEqual(gaps(pilgrim({ meningitisDate: "2026-11-02" })), ["vaccine_scan:oldCertificate"]);
});

test("the parents' authorisation is for a minor without father or mother on the trip", () => {
  const consent = ["parental_consent"];
  const child = (over) => pilgrim({ dateOfBirth: "2015-06-01", kind: "child_bed", ...over });
  const uncle = pilgrim();
  assert.deepEqual(gaps(pilgrim(), undefined, consent), []);
  assert.deepEqual(checks(pilgrim(), undefined, consent), []);
  assert.deepEqual(gaps(child(), undefined, consent), consent);
  assert.deepEqual(gaps(child({ parentalConsentAt: "2026-12-01T10:00:00.000Z" }), undefined, consent), []);

  const withUncle = child({ mahramId: uncle.id, mahramRelation: "uncle" });
  assert.deepEqual(gaps(withUncle, [withUncle, uncle], consent), consent);
  const withFather = child({ mahramId: uncle.id, mahramRelation: "father" });
  assert.deepEqual(gaps(withFather, [withFather, uncle], consent), []);
  // The father withdrew: the relation is only a trace.
  const alone = child({ mahramRelation: "father" });
  assert.deepEqual(gaps(alone, [alone], consent), consent);
});

test("a parent known from the family needs no choice on the trip", () => {
  const consent = ["parental_consent"];
  const father = pilgrim({ familyId: "f1", familyRelation: "رب العائلة" });
  const daughter = pilgrim({ dateOfBirth: "2015-06-01", gender: "female", familyId: "f1", familyRelation: "ابنة" });
  assert.deepEqual(gaps(daughter, [daughter, father], consent), []);
  assert.deepEqual(gaps(daughter, [daughter], consent), consent);
  // Travelling with an uncle, and the father is on the trip as well.
  const other = pilgrim();
  assert.deepEqual(gaps({ ...daughter, mahramId: other.id, mahramRelation: "uncle" }, [daughter, father, other], consent), []);
});

test("nothing is followed after the trip, nor before the settings are known", () => {
  assert.deepEqual(askedFor({ status: "open" }, ["photo"]), ["photo"]);
  assert.deepEqual(askedFor({ status: "completed" }, ["photo"]), []);
  assert.deepEqual(askedFor({ status: "open" }, undefined), []);
});
