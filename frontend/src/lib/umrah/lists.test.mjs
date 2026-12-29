import assert from "node:assert/strict";
import { test } from "node:test";
import { busesOf, byBooking, incompleteFiles, LIST_KINDS, listState, PACK_DEFAULTS, PACK_LISTS, phoneOf, roomCounts, roomingOf } from "./lists.ts";

const ids = (people) => people.map((p) => p.id);

test("a hotel's rooms with their people, without the empty ones, then those who have none", () => {
  const room = (id, stayId, roomType, ...pilgrimIds) => ({ id, stayId, roomType, pilgrimIds });
  const pkg = {
    pilgrims: ["a", "b", "c", "d"].map((id) => ({ id })),
    rooms: [room("1", "s1", "double", "c", "a"), room("2", "s1", "quad"), room("3", "s1", "quad", "b"), room("4", "s2", "single", "d")],
  };
  const { rooms, waiting } = roomingOf(pkg, "s1");
  assert.deepEqual(
    rooms.map(({ room, people }) => [room.id, ids(people)]),
    [
      ["1", ["a", "c"]],
      ["3", ["b"]],
    ],
  );
  assert.deepEqual(ids(waiting), ["d"]);
  assert.deepEqual(roomCounts(rooms), [
    { roomType: "quad", count: 1 },
    { roomType: "double", count: 1 },
  ]);
});

test("buses in the order of their numbers, people without one last", () => {
  const people = [
    ["a", "10"],
    ["b", null],
    ["c", "2"],
    ["d", " 10 "],
    ["e", "VIP"],
    ["f", "vip"],
    ["g", "  "],
  ].map(([id, busNumber]) => ({ id, busNumber }));
  assert.deepEqual(
    busesOf(people).map(({ bus, people }) => [bus, ids(people)]),
    [
      ["2", ["c"]],
      ["10", ["a", "d"]],
      ["VIP", ["e", "f"]],
      [null, ["b", "g"]],
    ],
  );
  assert.deepEqual(busesOf([]), []);
});

test("a pilgrim without a number is called on the payer's", () => {
  const bookings = [
    { id: "b1", customerId: "c1", customer: { name: "Karim", phone: "0550" } },
    { id: "b2", customerId: "c2", customer: { name: "Nadia", phone: null } },
  ];
  const pilgrim = (values) => ({ bookingId: "b1", customerId: "c9", phone: null, whatsapp: null, ...values });
  assert.deepEqual(phoneOf(pilgrim({ phone: "0661" }), bookings), { number: "0661", own: true, payer: "Karim" });
  assert.deepEqual(phoneOf(pilgrim({ whatsapp: "0770" }), bookings), { number: "0770", own: true, payer: "Karim" });
  assert.deepEqual(phoneOf(pilgrim({}), bookings), { number: "0550", own: false, payer: "Karim" });
  assert.equal(phoneOf(pilgrim({ customerId: "c1" }), bookings).own, true);
  assert.equal(phoneOf(pilgrim({ bookingId: "b2" }), bookings), null);
});

test("people booked together stay together", () => {
  const pkg = {
    bookings: [{ id: "b1" }, { id: "b2" }, { id: "gone" }],
    pilgrims: [
      { id: "a", bookingId: "b2" },
      { id: "b", bookingId: "b1" },
      { id: "c", bookingId: "b2" },
    ],
  };
  assert.deepEqual(
    byBooking(pkg).map(({ booking, people }) => [booking.id, ids(people)]),
    [
      ["b2", ["a", "c"]],
      ["b1", ["b"]],
    ],
  );
});

test("a file is incomplete for a paper, a step, the mahram or the money", () => {
  const pilgrim = (id, bookingId, values) => ({
    id,
    bookingId,
    gender: "male",
    dateOfBirth: "1980-01-01",
    kind: "adult",
    mahramId: null,
    mahramRelation: null,
    scans: { photo: "2026-01-01T10:00:00Z", passport: null, vaccine: null },
    steps: { visa: { state: "done", number: null, date: null, by: null } },
    ...values,
  });
  const pkg = {
    status: "open",
    departure: "2027-02-01",
    returnDate: "2027-02-15",
    flight: null,
    bookings: [
      { id: "ready", remaining: 0 },
      { id: "unpaid", remaining: 1000 },
      { id: "gaps", remaining: 0 },
    ],
    pilgrims: [
      pilgrim("done", "ready"),
      pilgrim("owes", "unpaid"),
      pilgrim("fine", "gaps"),
      pilgrim("face", "gaps", { scans: { photo: null, passport: null, vaccine: null } }),
      pilgrim("visa", "gaps", { steps: { visa: { state: "refused", number: null, date: null, by: null } } }),
      pilgrim("alone", "gaps", { gender: "female" }),
    ],
  };
  const settings = { pilgrimDocuments: ["photo"], followUpSteps: ["visa"], mahramRule: "women_minors" };
  const short = (list) =>
    list.map(({ booking, people }) => [
      booking.id,
      people.map(({ pilgrim, documents, steps, mahram }) => [pilgrim.id, documents.map((d) => d.document), steps, mahram]),
    ]);
  assert.deepEqual(short(incompleteFiles(pkg, settings)), [
    ["unpaid", []],
    [
      "gaps",
      [
        ["face", ["photo"], [], false],
        ["visa", [], ["visa"], false],
        ["alone", [], [], true],
      ],
    ],
  ]);
  // The trip is over: only the money is still asked for.
  assert.deepEqual(short(incompleteFiles({ ...pkg, status: "completed" }, settings)), [["unpaid", []]]);
  // Settings not known yet: nobody is accused of anything.
  assert.deepEqual(short(incompleteFiles(pkg, undefined)), [["unpaid", []]]);
});

test("a list with nothing to print cannot be chosen, nor the incomplete files before the settings are known", () => {
  const settings = { pilgrimDocuments: [], followUpSteps: [], mahramRule: "never" };
  const pkg = { status: "open", stays: [], rooms: [], pilgrims: [], bookings: [{ id: "b", remaining: 0 }] };
  const states = (trip, known) => LIST_KINDS.map((list) => listState(list, trip, known));
  assert.deepEqual(states(pkg, settings), ["nothing", "ready", "ready", "nothing"]);
  assert.deepEqual(states({ ...pkg, stays: [{ id: "s" }], bookings: [{ id: "b", remaining: 500 }] }, settings), ["ready", "ready", "ready", "ready"]);
  assert.equal(listState("incomplete", pkg, undefined), "loading");
});

test("the departure pack holds every list, and the one that says who owes money only on request", () => {
  assert.deepEqual(PACK_LISTS, ["manifest", ...LIST_KINDS]);
  assert.deepEqual(
    PACK_LISTS.filter((list) => !PACK_DEFAULTS.includes(list)),
    ["incomplete"],
  );
});
