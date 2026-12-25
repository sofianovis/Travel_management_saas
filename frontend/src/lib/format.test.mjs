import assert from "node:assert/strict";
import { test } from "node:test";
import { dayFirst, internationalPhone, whatsappUrl } from "./format.ts";

test("a date as typed in Algeria", () => {
  assert.equal(dayFirst("1975-03-09"), "09/03/1975");
});

test("a phone number with its country", () => {
  assert.equal(internationalPhone("0550 11 22 33"), "213550112233");
  assert.equal(internationalPhone("+213 550-11-22-33"), "213550112233");
  assert.equal(internationalPhone("00213550112233"), "213550112233");
  assert.equal(internationalPhone("+33612345678"), "33612345678");
  assert.equal(internationalPhone("—"), "");
  // The first 0 left out.
  assert.equal(internationalPhone("550 11 22 33"), "213550112233");
  assert.equal(internationalPhone("213550112233"), "213550112233");
  assert.equal(internationalPhone("50 123 4567", "966"), "966501234567");
  assert.equal(internationalPhone("966501234567", "966"), "966501234567");
});

test("a WhatsApp link, or none without a number", () => {
  assert.equal(whatsappUrl("0550112233"), "https://wa.me/213550112233");
  assert.equal(whatsappUrl("0550112233", "سلام"), `https://wa.me/213550112233?text=${encodeURIComponent("سلام")}`);
  assert.equal(whatsappUrl(null), null);
  assert.equal(whatsappUrl(" "), null);
});
