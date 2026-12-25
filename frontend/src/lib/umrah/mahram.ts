import type { Gender, MahramRelation, MahramRule, Pilgrim, UmrahPackage } from "../api/types";
import { MAHRAM_RELATIONS } from "../api/values.ts";
import { FAMILY_HEAD, RELATION_KEYS } from "../family.ts";
import { businessToday } from "../format.ts";
import { ageOn } from "./travellers.ts";

/**
 * The mahram of a pilgrim (phase 2, piece 4, step B): who is asked for one,
 * who can be chosen on the trip, and what is proposed from the customers'
 * files. These are warnings: nothing here stops staff, and no written rule
 * was found (docs/PHASE_2_UMRAH.md).
 */

/** The age of majority in Algeria (Civil Code, article 40), counted on the departure. */
const MAJORITY = 19;

type Trip = Pick<UmrahPackage, "departure">;
type Person = Pick<
  Pilgrim,
  | "id"
  | "bookingId"
  | "name"
  | "nameLatin"
  | "gender"
  | "dateOfBirth"
  | "kind"
  | "mahramId"
  | "mahramRelation"
  | "mahramNote"
  | "familyId"
  | "familyRelation"
>;

/** Without a birth date, someone registered as a child is one. */
export function isMinor({ dateOfBirth, kind }: Pick<Person, "dateOfBirth" | "kind">, { departure }: Trip): boolean {
  const age = ageOn(dateOfBirth, departure ?? businessToday());
  return age === null ? kind !== "adult" : age < MAJORITY;
}

/** A minor travels with an adult, a woman with her mahram: which of the two words the texts use. */
export const mahramWord = (pilgrim: Pick<Person, "dateOfBirth" | "kind">, trip: Trip) => (isMinor(pilgrim, trip) ? "minor" : "adult");

export type MahramStatus =
  /** Someone on the trip was chosen. */
  | "chosen"
  /** The person chosen has withdrawn: another one is needed, whatever the agency's rule. */
  | "left"
  /** The agency wants its staff warned. */
  | "missing"
  /** It cannot be told whether one is needed: the sex is not on file. */
  | "unknown"
  /** Can be chosen, and the agency does not ask for it. */
  | "optional"
  /** A man: nobody asks. */
  | "none";

/** `rule` is undefined until the agency's settings are known: nobody is warned about meanwhile. */
export function mahramStatus(pilgrim: Person, trip: Trip, rule: MahramRule | undefined): MahramStatus {
  if (pilgrim.mahramId) return "chosen";
  if (pilgrim.mahramRelation) return "left";
  if (isMinor(pilgrim, trip)) return rule === undefined || rule === "never" ? "optional" : "missing";
  if (pilgrim.gender === "male") return "none";
  if (rule !== "women_minors") return "optional";
  return pilgrim.gender === "female" ? "missing" : "unknown";
}

/** What the filter of the list counts. */
export const needsMahram = (status: MahramStatus) => status === "missing" || status === "left";

/**
 * Who can be chosen, those of the same booking first: any adult for a minor,
 * men otherwise. Someone whose sex is not on file stays in the list, and so
 * does a young man registered as an adult: whether he counts is for the
 * agency to judge.
 */
export function mahramCandidates<P extends Person>(pilgrim: Person, everyone: readonly P[], trip: Trip): P[] {
  const minor = isMinor(pilgrim, trip);
  const suits = (p: P) => p.kind === "adult" && (minor || p.gender !== "female");
  const others = everyone.filter((p) => p.id !== pilgrim.id && (p.id === pilgrim.mahramId || suits(p)));
  const together = (p: P) => p.bookingId === pilgrim.bookingId;
  return [...others.filter(together), ...others.filter((p) => !together(p))];
}

const OF_WOMEN: ReadonlySet<MahramRelation> = new Set(["mother", "grandmother", "sister", "aunt"]);
/** A minor has none of these yet. */
const OF_ADULTS: ReadonlySet<MahramRelation> = new Set(["son", "grandson", "nephew", "son_in_law"]);
const OF_WIVES: ReadonlySet<MahramRelation> = new Set(["husband", "father_in_law"]);

/** What this person can be to the pilgrim, from the sex of both and the pilgrim's age. */
export function relationsFor(pilgrim: Person, person: Pick<Person, "gender"> | undefined, trip: Trip): MahramRelation[] {
  const minor = isMinor(pilgrim, trip);
  return MAHRAM_RELATIONS.filter((relation) => {
    if (relation === "other") return true;
    if (relation === "guardian") return minor;
    if (OF_WOMEN.has(relation)) return minor && person?.gender !== "male";
    if (person?.gender === "female") return false;
    if (OF_ADULTS.has(relation)) return !minor;
    // A wife may be 18; someone registered as a child is not one.
    return !OF_WIVES.has(relation) || (pilgrim.gender !== "male" && pilgrim.kind === "adult");
  });
}

// --- What the customers' files already say ------------------------------------

const KEYS: Record<string, (typeof RELATION_KEYS)[keyof typeof RELATION_KEYS] | undefined> = RELATION_KEYS;
const asRelation = (key: string | undefined) => MAHRAM_RELATIONS.find((relation) => relation === key);

/** What the head of a family is to its members, by what they are to the head. */
const HEAD_IS: Record<string, Partial<Record<Gender, MahramRelation>> | undefined> = {
  wife: { male: "husband" },
  son: { male: "father", female: "mother" },
  daughter: { male: "father", female: "mother" },
  mother: { male: "son" },
  brother: { male: "brother", female: "sister" },
  sister: { male: "brother", female: "sister" },
};
/** What members of a family are to the head's children. */
const TO_CHILDREN: Record<string, MahramRelation | undefined> = {
  son: "brother",
  daughter: "sister",
  wife: "mother",
  brother: "uncle",
  sister: "aunt",
};

/** What `person` is to the pilgrim when both are in the same family (customers page). */
function familyLink(pilgrim: Person, person: Person): MahramRelation | undefined {
  if (!pilgrim.familyId || pilgrim.familyId !== person.familyId) return undefined;
  const [mine, theirs] = [KEYS[pilgrim.familyRelation ?? ""] ?? "", KEYS[person.familyRelation ?? ""] ?? ""];
  if (theirs === "head") return HEAD_IS[mine]?.[person.gender ?? "male"];
  if (mine === "head") return asRelation(theirs);
  return mine === "son" || mine === "daughter" ? TO_CHILDREN[theirs] : undefined;
}

const sameName = (a: string, b: string | null) => a.trim().replace(/\s+/g, " ").toLowerCase() === b?.trim().replace(/\s+/g, " ").toLowerCase();

/**
 * Who to propose: the person already chosen, the name typed on the customer's
 * file, the family, or the only one who suits in the booking. Staff confirm
 * it. `relation` is "" when it is not known.
 */
export function proposeMahram<P extends Person>(
  pilgrim: Person,
  candidates: readonly P[],
  trip: Trip,
): { person?: P; relation: MahramRelation | "" } {
  const chosen = candidates.find((p) => p.id === pilgrim.mahramId);
  if (chosen) return { person: chosen, relation: pilgrim.mahramRelation ?? "" };

  const { mahramNote } = pilgrim;
  const noted = mahramNote && candidates.find((p) => sameName(mahramNote.name, p.name) || sameName(mahramNote.name, p.nameLatin));
  const family = candidates.filter((p) => familyLink(pilgrim, p));
  const together = candidates.filter((p) => p.bookingId === pilgrim.bookingId);
  const person = noted || family.find((p) => p.familyRelation === FAMILY_HEAD) || family[0] || (together.length === 1 ? together[0] : undefined);
  if (!person) return { relation: "" };

  const relation = (person === noted && asRelation(KEYS[mahramNote?.relation?.trim() ?? ""])) || familyLink(pilgrim, person);
  return { person, relation: relation && relationsFor(pilgrim, person, trip).includes(relation) ? relation : "" };
}

/** Each person who leaves although someone who stays travels with them. */
export function leftWithoutMahram<P extends Person>(leaving: readonly P[], everyone: readonly P[]): Array<{ mahram: P; staying: P[] }> {
  const gone = new Set(leaving.map((p) => p.id));
  return leaving
    .map((mahram) => ({ mahram, staying: everyone.filter((p) => p.mahramId === mahram.id && !gone.has(p.id)) }))
    .filter(({ staying }) => staying.length > 0);
}
