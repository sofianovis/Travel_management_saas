import assert from "node:assert/strict";
import { test } from "node:test";
import { checkRoom, freeBeds, isGrown, lacksSex, needsCheck, roomsFor, stayNames } from "./rooms.ts";

const rule = { trip: { departure: "2027-02-20", returnDate: "2027-03-06" }, childAgeLimit: 12 };
let next = 0;
/** A man of his own booking who paid a quad, unless said otherwise. */
const person = (over = {}) => ({
  id: `p${++next}`,
  bookingId: `b${next}`,
  gender: "male",
  dateOfBirth: "1980-01-01",
  kind: "adult",
  roomType: "quad",
  mahramId: null,
  familyId: null,
  ...over,
});
const woman = (over) => person({ gender: "female", ...over });
const strangers = (...people) => checkRoom("quint", people, rule).strangers?.map((p) => p.id) ?? null;

test("grown is the agency's child age on the return", () => {
  assert.equal(isGrown(person({ dateOfBirth: "2015-03-06" }), rule), true);
  assert.equal(isGrown(person({ dateOfBirth: "2015-03-07" }), rule), false);
  assert.equal(isGrown(person({ dateOfBirth: null }), rule), true);
  assert.equal(isGrown(person({ dateOfBirth: null, kind: "child_bed" }), rule), false);
  // A small child whose sex is not on file goes anywhere.
  assert.equal(lacksSex(person({ gender: null, dateOfBirth: "2022-01-01" }), rule), false);
  assert.equal(lacksSex(person({ gender: null }), rule), true);
});

test("a man and a woman share a room when they are together", () => {
  const man = person();
  assert.equal(strangers(man, person(), person()), null);
  assert.deepEqual(strangers(man, woman({ id: "w" })), [man.id, "w"]);
  assert.equal(strangers(man, woman({ bookingId: man.bookingId })), null);
  assert.equal(strangers(man, woman({ mahramId: man.id })), null);
  const sister = woman();
  assert.equal(strangers(person({ mahramId: sister.id }), sister), null);
  assert.equal(strangers(person({ familyId: "f" }), woman({ familyId: "f" })), null);
});

test("together is checked for each pair", () => {
  const [husband, wife] = [person({ bookingId: "x" }), woman({ bookingId: "x" })];
  // Her brother, on another booking: linked to her alone, and no other woman is there.
  const brother = person();
  assert.equal(strangers(husband, { ...wife, mahramId: brother.id }, brother), null);
  const friend = woman();
  assert.deepEqual(strangers(husband, wife, friend), [husband.id, friend.id]);
});

test("a boy under the age stays with the women, not above it", () => {
  assert.equal(strangers(woman(), person({ dateOfBirth: "2018-01-01" })), null);
  assert.notEqual(strangers(woman(), person({ dateOfBirth: "2012-01-01", kind: "child_bed" })), null);
});

test("another type than paid and a missing sex are said, for those who take a bed", () => {
  const [paid, other, baby] = [person(), person({ roomType: "double" }), person({ roomType: "double", kind: "infant", dateOfBirth: "2026-05-01" })];
  const check = checkRoom("quad", [paid, other, baby], rule);
  assert.deepEqual(check.paidAnother, [other]);
  assert.equal(needsCheck(check), true);
  assert.equal(needsCheck(checkRoom("quad", [paid, baby], rule)), false);
  assert.equal(checkRoom("quad", [person({ gender: null })], rule).lackSex.length, 1);
  assert.equal(freeBeds("quad", [paid, other, baby]), 2);
});

test("the rooms proposed: their own people first, those with a warning last, never a full one", () => {
  const mover = person({ bookingId: "x" });
  const room = (id, roomType, ...people) => ({ room: { id, roomType }, people });
  const rooms = [
    room("women", "quad", woman()),
    room("full", "double", person(), person()),
    room("double", "double", person()),
    room("men", "quad", person()),
    room("family", "quad", woman({ bookingId: "x" })),
  ];
  const ids = (movers, list = rooms) => roomsFor(list, movers, rule).map((r) => r.room.id);
  assert.deepEqual(ids([mover]), ["family", "men", "double", "women"]);
  // Three people do not fit in the double, and two of them are strangers to the family.
  assert.deepEqual(ids([mover, person(), person()]), ["men", "women", "family"]);
  // Not the room they are in; for two people in two rooms, one of them is a move.
  const mate = person();
  const here = room("here", "quad", mover, mate);
  assert.deepEqual(ids([mover, mate], [here, rooms[3]]), ["men"]);
  assert.deepEqual(ids([mover, rooms[3].people[0]], [here, rooms[3]]).sort(), ["here", "men"]);
});

test("hotels are told apart", () => {
  const stay = (id, city, hotel = null) => ({ id, city, hotel });
  const names = (...stays) => [...stayNames(stays, (s) => s.city).values()];
  assert.deepEqual(names(stay(1, "Madinah", "X"), stay(2, "Makkah")), ["Madinah", "Makkah"]);
  assert.deepEqual(names(stay(1, "Makkah", "Hilton"), stay(2, "Madinah"), stay(3, "Makkah")), ["Makkah (Hilton)", "Madinah", "Makkah (3)"]);
});
