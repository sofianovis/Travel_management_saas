import type { Customer } from "./types";
import { FAMILY_HEAD, familyKey, inFamily } from "../family";
import type { FieldNames, Save } from "../saving/save";
import { api } from "./client";

/**
 * The family someone is about to join through `person`. A person without one
 * starts it and becomes its head. If a colleague put them in another family
 * meanwhile and that is kept, it is the one to join.
 */
export async function familyToJoin(save: Save, person: Pick<Customer, "id" | "familyId">, names: FieldNames): Promise<string> {
  if (person.familyId) return person.familyId;
  const started = await save.edit(`/customers/${person.id}`, inFamily(person, person.id, FAMILY_HEAD), names);
  return started ? person.id : familyKey(await api.get<Customer>(`/customers/${person.id}`));
}
