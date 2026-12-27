import type { Customer, CustomerSummary, Gender } from "./api/types";
import { editOf } from "./saving/edit.ts";

/** Stored as they are; shown through useStoredLabels(). */
export const FAMILY_RELATIONS = ["زوجة", "زوج", "ابن", "ابنة", "أب", "أم", "أخ", "أخت", "قريب"] as const;
export const FAMILY_HEAD = "رب العائلة";

/** Stored relation -> its name in the "labels.familyRelation" texts. */
export const RELATION_KEYS = {
  [FAMILY_HEAD]: "head",
  زوجة: "wife",
  زوج: "husband",
  ابن: "son",
  ابنة: "daughter",
  أب: "father",
  أم: "mother",
  أخ: "brother",
  أخت: "sister",
  قريب: "relative",
} as const satisfies Record<(typeof FAMILY_RELATIONS)[number] | typeof FAMILY_HEAD, string>;

/** The sex a relation tells; none for "relative". */
export const RELATION_GENDER: Partial<Record<string, Gender>> = {
  زوجة: "female",
  زوج: "male",
  ابن: "male",
  ابنة: "female",
  أب: "male",
  أم: "female",
  أخ: "male",
  أخت: "female",
};

/**
 * A family is the customers sharing one `familyId`: the id of the customer
 * who started it (the head). A customer not linked yet is a family of one,
 * keyed by their own id.
 */
export const familyKey = (customer: Pick<Customer, "id" | "familyId">) => customer.familyId || customer.id;

/** Puts a customer in a family, or takes them out (""), unless a colleague moved them meanwhile. */
export const inFamily = (
  customer: Pick<Customer, "familyId"> & Partial<Pick<Customer, "familyRelation">>,
  familyId: string,
  familyRelation: string,
) => editOf<object>({}, { familyId, familyRelation }, customer, [["familyId", "familyRelation"]]);

export function familyMembersOf(customer: Pick<Customer, "id" | "familyId">, everyone: CustomerSummary[]) {
  const key = familyKey(customer);
  // The head's familyId is their own id, so this includes them too.
  return everyone.filter((c) => c.id !== customer.id && c.familyId === key);
}
