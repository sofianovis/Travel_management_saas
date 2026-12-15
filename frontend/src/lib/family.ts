import type { Customer, CustomerSummary } from "./api/types";

export const FAMILY_RELATIONS = ["زوجة", "زوج", "ابن", "ابنة", "أب", "أم", "أخ", "أخت", "قريب"] as const;
export const FAMILY_HEAD = "رب العائلة";

/**
 * A family is the customers sharing one `familyId`: the id of the customer
 * who started it (the head). A customer not linked yet is a family of one,
 * keyed by their own id.
 */
export const familyKey = (customer: Pick<Customer, "id" | "familyId">) => customer.familyId || customer.id;

export function familyMembersOf(customer: Pick<Customer, "id" | "familyId">, everyone: CustomerSummary[]) {
  const key = familyKey(customer);
  // The head's familyId is their own id, so this includes them too.
  return everyone.filter((c) => c.id !== customer.id && c.familyId === key);
}
