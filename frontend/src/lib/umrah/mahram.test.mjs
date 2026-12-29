import assert from "node:assert/strict";
import { test } from "node:test";
import { isMinor, leftWithoutMahram, mahramCandidates, mahramStatus, needsMahram, proposeMahram, relationsFor } from "./mahram.ts";

const trip = { departure: "2027-02-20" };
let next = 0;
/** An adult of their own booking, in nobody's family, unless said otherwise. */
const person = (over = {}) => ({
  id: `p${++next}`,
  bookingId: `b${next}`,
  name: `Person ${next}`,
  nameLatin: null,
  gender: "male",
  dateOfBirth: "1980-01-01",
  kind: "adult",
  mahramId: null,
  mahramRelation: null,
  mahramNote: null,
  familyId: null,
  familyRelation: null,
  ...over,
});
const woman = (over) => person({ gender: "female", ...over });
const boy = (over) => person({ dateOfBirth: "2015-06-01", kind: "child_bed", ...over });

test("a minor is under 19 on the departure", () => {
  assert.equal(isMinor(person({ dateOfBirth: "2008-02-21" }), trip), true);
  assert.equal(isMinor(person({ dateOfBirth: "2008-02-20" }), trip), false);
  // Without a birth date, the kind they were registered as.
  assert.equal(isMinor(person({ dateOfBirth: null }), trip), false);
  assert.equal(isMinor(person({ dateOfBirth: null, kind: "infant" }), trip), true);
});

test("each agency's rule says who staff are warned about", () => {
  const statuses = (rule) => [woman(), boy(), person(), person({ gender: null })].map((p) => mahramStatus(p, trip, rule));
  assert.deepEqual(statuses("women_minors"), ["missing", "missing", "none", "unknown"]);
  assert.deepEqual(statuses("minors"), ["optional", "missing", "none", "optional"]);
  assert.deepEqual(statuses("never"), ["optional", "optional", "none", "optional"]);
  // Until the settings are known, nobody is.
  assert.deepEqual(statuses(undefined), ["optional", "optional", "none", "optional"]);
});

test("a mahram who withdrew is told whatever the rule", () => {
  for (const rule of ["women_minors", "minors", "never"]) {
    assert.equal(mahramStatus(woman({ mahramRelation: "husband" }), trip, rule), "left");
    assert.equal(mahramStatus(woman({ mahramId: "x", mahramRelation: "husband" }), trip, rule), "chosen");
  }
  assert.deepEqual(["left", "missing", "chosen", "unknown", "optional", "none"].filter(needsMahram), ["left", "missing"]);
});

test("a woman chooses among men, a minor among adults, their booking first", () => {
  const her = woman({ bookingId: "family" });
  const child = boy({ bookingId: "family" });
  const stranger = person();
  const unknown = person({ gender: null });
  const husband = person({ bookingId: "family" });
  const everyone = [stranger, unknown, her, child, husband];
  assert.deepEqual(mahramCandidates(her, everyone, trip), [husband, stranger, unknown]);
  assert.deepEqual(mahramCandidates(child, everyone, trip), [her, husband, stranger, unknown]);
  // Someone already chosen stays in the list, even when their file changed since.
  const linked = { ...her, mahramId: child.id, mahramRelation: "son" };
  assert.ok(mahramCandidates(linked, everyone, trip).includes(child));
});

test("the relations follow the sex of both, and the age", () => {
  const her = relationsFor(woman(), person(), trip);
  assert.ok(her.includes("husband") && her.includes("son_in_law") && her.includes("other"));
  assert.ok(!her.includes("mother") && !her.includes("guardian"));
  assert.deepEqual(relationsFor(boy(), woman(), trip), ["mother", "grandmother", "sister", "aunt", "guardian", "other"]);
  assert.deepEqual(relationsFor(boy(), person(), trip), ["father", "brother", "grandfather", "uncle", "guardian", "other"]);
  assert.deepEqual(relationsFor(boy({ gender: "female" }), person(), trip), ["father", "brother", "grandfather", "uncle", "guardian", "other"]);
  // A wife of 18 is a minor too.
  assert.ok(relationsFor(woman({ dateOfBirth: "2008-06-01" }), person(), trip).includes("husband"));
  // The sex of the adult is not on file: both lists.
  assert.ok(relationsFor(boy(), person({ gender: null }), trip).includes("mother"));
});

test("the mahram typed on the file is proposed when they are on the trip", () => {
  const her = woman({ bookingId: "b", mahramNote: { name: " karim  BENALI ", relation: "زوج" } });
  const karim = person({ nameLatin: "KARIM BENALI" });
  const brother = person({ bookingId: "b" });
  assert.deepEqual(proposeMahram(her, [brother, karim], trip), { person: karim, relation: "husband" });
  // Written in other words: the person, and staff choose the relation.
  const vague = { ...her, mahramNote: { name: "Karim Benali", relation: "قريب العائلة" } };
  assert.deepEqual(proposeMahram(vague, [karim], trip), { person: karim, relation: "" });
});

test("the family on the customers page tells who and what they are", () => {
  const family = (relation, over) => ({ familyId: "f", familyRelation: relation, ...over });
  const head = person(family("رب العائلة"));
  const son = person(family("ابن"));
  const proposed = (pilgrim, people = [son, head]) => {
    const { person: found, relation } = proposeMahram(pilgrim, people, trip);
    return [found?.id, relation];
  };
  assert.deepEqual(proposed(woman(family("زوجة"))), [head.id, "husband"]);
  assert.deepEqual(proposed(woman(family("ابنة"))), [head.id, "father"]);
  assert.deepEqual(proposed(woman(family("أم"))), [head.id, "son"]);
  assert.deepEqual(proposed(woman(family("أخت"))), [head.id, "brother"]);
  // Without the head: a daughter with her brother, a boy with his mother.
  assert.deepEqual(proposed(woman(family("ابنة")), [son]), [son.id, "brother"]);
  const mother = woman(family("زوجة"));
  assert.deepEqual(proposed(boy(family("ابن")), [mother]), [mother.id, "mother"]);
  // The head herself: what each one is to her.
  assert.deepEqual(proposed(woman(family("رب العائلة")), [son]), [son.id, "son"]);
  // "Relative" says too little, and another family nothing.
  assert.deepEqual(proposed(woman(family("قريب")), [head]), [undefined, ""]);
  assert.deepEqual(proposed(woman({ familyId: "g", familyRelation: "زوجة" }), [head]), [undefined, ""]);
});

test("otherwise the only one who suits in the booking, and nobody when several do", () => {
  const her = woman({ bookingId: "b" });
  const one = person({ bookingId: "b" });
  const two = person({ bookingId: "b" });
  assert.deepEqual(proposeMahram(her, [one, person()], trip), { person: one, relation: "" });
  assert.deepEqual(proposeMahram(her, [one, two], trip), { relation: "" });
  const linked = { ...her, mahramId: two.id, mahramRelation: "brother" };
  assert.deepEqual(proposeMahram(linked, [one, two], trip), { person: two, relation: "brother" });
});

test("a withdrawal names those who stay without the one they travel with", () => {
  const husband = person();
  const wife = woman({ mahramId: husband.id, mahramRelation: "husband" });
  const daughter = woman({ mahramId: husband.id, mahramRelation: "father" });
  const everyone = [husband, wife, daughter];
  assert.deepEqual(leftWithoutMahram([husband, daughter], everyone), [{ mahram: husband, staying: [wife] }]);
  assert.deepEqual(leftWithoutMahram(everyone, everyone), []);
  assert.deepEqual(leftWithoutMahram([wife], everyone), []);
});
