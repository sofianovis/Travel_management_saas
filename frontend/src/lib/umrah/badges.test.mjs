import assert from "node:assert/strict";
import { test } from "node:test";
import { BADGE_SIZES, badgeHotels, badgesPerPage, fromAbroad, guidePhones, nameSize, pagesOf, showsPhoto } from "./badges.ts";

test("a page of badges fits on an A4 sheet", () => {
  for (const { width, height, columns, rows } of Object.values(BADGE_SIZES)) {
    assert.ok(width * columns <= 210);
    assert.ok(height * rows <= 297);
  }
  assert.deepEqual([badgesPerPage("large"), badgesPerPage("small")], [4, 10]);
});

test("the guide's Saudi number comes first, and each is called with its own country", () => {
  // The same digits are a mobile number in both countries.
  assert.deepEqual(guidePhones({ guidePhone: "0550 11 22 33", guidePhoneSaudi: "0550 11 22 33" }), [
    { number: "0550 11 22 33", dial: "+966550112233" },
    { number: "+213 550 11 22 33", dial: "+213550112233" },
  ]);
  assert.deepEqual(guidePhones({ guidePhone: null, guidePhoneSaudi: "+966 50 123 4567" }), [{ number: "+966 50 123 4567", dial: "+966501234567" }]);
  assert.equal(guidePhones({ guidePhone: null, guidePhoneSaudi: "50 123 4567" })[0].dial, "+966501234567");
  // A guide who kept an Algerian number there.
  assert.equal(guidePhones({ guidePhone: null, guidePhoneSaudi: "+213 550 11 22 33" })[0].dial, "+213550112233");
  assert.deepEqual(guidePhones({ guidePhone: null, guidePhoneSaudi: null }), []);
});

test("Algerian numbers are written as they are called from abroad", () => {
  assert.equal(fromAbroad("0550112233"), "+213 550 11 22 33");
  assert.equal(fromAbroad("023 45 67 89"), "+213 23 45 67 89");
  assert.equal(fromAbroad("00213 550 112233"), "+213 550 11 22 33");
  assert.equal(fromAbroad("+966501234567"), "+966 50 123 4567");
  assert.equal(fromAbroad("+33 6 12 34 56 78"), "+33 6 12 34 56 78");
});

test("each hotel is written once, and only when it has a name", () => {
  const stay = (city, hotel) => ({ city, otherCity: null, hotel });
  const stays = [stay("makkah", "A"), stay("madinah", "B"), stay("makkah", null), stay("makkah", "A"), stay("makkah", "C")];
  assert.deepEqual(
    badgeHotels(stays).map(({ hotel }) => hotel),
    ["A", "B", "C"],
  );
});

test("photos as staff choose", () => {
  const shown = (choice) => ["male", "female", null].map((gender) => showsPhoto({ gender }, choice));
  assert.deepEqual(shown("everyone"), [true, true, true]);
  assert.deepEqual(shown("men"), [true, false, false]);
  assert.deepEqual(shown("nobody"), [false, false, false]);
});

test("pages of a list", () => {
  assert.deepEqual(pagesOf([1, 2, 3, 4, 5], 4), [[1, 2, 3, 4], [5]]);
  assert.deepEqual(pagesOf([], 4), []);
});

test("the longer the name, the smaller its letters", () => {
  const size = (name) => nameSize(name, { max: 20, min: 10 }, 60);
  assert.equal(size("سعاد بن علي"), 20);
  assert.equal(size("شمس الضحى بن سيدي حسن"), 13.6);
  // The same length in Latin capitals is wider.
  assert.equal(size("MOHAMED WAHIB MAHDAWI"), 11.9);
  assert.equal(size("Mohamed Lamine Abdelkader Ben Ali Zerrouki"), 10);
  assert.equal(size(""), 20);
});
