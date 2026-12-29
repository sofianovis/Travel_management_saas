import type { Gender } from "../api/types";
import { FAMILY_RELATIONS, RELATION_GENDER } from "../family.ts";
import { fold } from "../search-text.ts";
import { namesOf } from "./lines.ts";
import type { DraftLine, LineStatus, ReviewedLine } from "./review.ts";

/**
 * A family read from its passport photos while a booking is typed: who comes,
 * who pays, and what each one is to the payer.
 */

type Relation = (typeof FAMILY_RELATIONS)[number];

/** What people are to each other when staff say nothing more, as in the quick customer form. */
export const DEFAULT_RELATION: Relation = "قريب";

/** The relations someone of this sex can have ("" when it is not known). */
export const relationsFor = (gender: string): Relation[] =>
  FAMILY_RELATIONS.filter((relation) => {
    const told: Gender | undefined = RELATION_GENDER[relation];
    return !told || gender === "" || told === gender;
  });

/** The relation chosen, unless the sex was corrected since and it no longer goes with it. */
export const relationOf = (chosen: string | undefined, gender: string): Relation =>
  relationsFor(gender).find((relation) => relation === chosen) ?? DEFAULT_RELATION;

/** Left out by staff, or the same passport twice. */
const OUT: readonly LineStatus[] = ["skipped", "repeated"];

/** The people who go in the booking. */
export const comingWith = <L extends DraftLine>(reviewed: readonly ReviewedLine<L>[]) => reviewed.filter(({ status }) => !OUT.includes(status));

/** Compared by staff, or already a customer: nothing more to ask about them. */
const isSettled = (status: LineStatus) => status === "ready" || status === "known" || status === "saved";

/**
 * Who pays among these people, when the booking has no payer yet: the one
 * staff chose, or the only one there. Null: staff have to say.
 */
export const payerAmong = <L extends DraftLine>(people: readonly ReviewedLine<L>[], chosen: number | null) =>
  people.find(({ line }) => line.id === chosen) ?? (people.length === 1 ? people[0] : null);

/** The name without order, accents or capitals, and the birth date; "" when one is missing. */
const personKey = ({ values }: DraftLine) => {
  const { arabic, latin } = namesOf(values);
  const words = fold(latin || arabic)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .sort();
  return words.length > 0 && values.dateOfBirth ? `${words.join(" ")} ${values.dateOfBirth}` : "";
};

/**
 * Someone photographed with two passports, the old and the new: the numbers
 * differ, so nothing else sees it, and they would become two customers. The
 * one without a file, or the second one, unless staff said it is another
 * person (`apart`). Two photos of known customers create nothing.
 */
export function seenTwice<L extends DraftLine>(people: readonly ReviewedLine<L>[], apart: ReadonlySet<number>): ReviewedLine<L> | null {
  const seen = new Map<string, ReviewedLine<L>>();
  for (const person of people) {
    const key = person.line.pending || apart.has(person.line.id) ? "" : personKey(person.line);
    if (key === "") continue;
    const first = seen.get(key);
    if (!first) seen.set(key, person);
    else if (person.status !== "known") return person;
    else if (first.status !== "known") return first;
  }
  return null;
}

/** Why the family cannot be added yet; null when it can. */
export function familyBlocked(people: readonly ReviewedLine[], hasPayer: boolean): "nobody" | "check" | "payer" | null {
  if (people.length === 0) return "nobody";
  if (!people.every(({ status }) => isSettled(status))) return "check";
  return hasPayer ? null : "payer";
}
