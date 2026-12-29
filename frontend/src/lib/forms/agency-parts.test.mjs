import assert from "node:assert/strict";
import { test } from "node:test";
import { AGENCY_PARTS, partsWith } from "./agency-parts.ts";

test("the parts that hold the changed fields, in the order of the screen", () => {
  assert.deepEqual(partsWith([]), []);
  assert.deepEqual(partsWith(["umrahTerms", "rib", "agencyName"]), ["identity", "money", "umrah"]);
  assert.deepEqual(partsWith(["licenceExpiry", "insuranceExpiry"]), ["licence"]);
  assert.ok(AGENCY_PARTS.every((part) => typeof part === "string"));
});
