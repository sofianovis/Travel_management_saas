/**
 * What an edit window sends: only the fields that were changed, each with
 * what it held when the window read the record (`base`). The API then refuses
 * to go over a colleague's change (docs/SAVING.md).
 */

type Fields = Record<string, unknown>;

export interface Edit {
  changes: Fields;
  base: Fields;
  /** Fields that only make sense together: one changed, all are sent; one given up, all are. */
  together: ReadonlyArray<readonly string[]>;
}

/** Missing, null and "" all mean "nothing". */
const text = (value: unknown) => JSON.stringify(value === "" || value === undefined ? null : value);

const groupOf = (field: string, together: Edit["together"]) => together.find((group) => group.includes(field)) ?? [field];

/**
 * `before` and `after`: the request body for the record as it was read, and as
 * it was typed. Built by the same function, so what a form computes (a full
 * name, a season) counts as changed only when it is. `record` is the record as
 * the API gave it: the base is taken there, not from the form, which fills in
 * what is missing. A field `before` leaves out (hidden for that record) is
 * compared with the record.
 */
export function editOf<P extends object>(before: P, after: P, record: object, together: Edit["together"] = []): Edit {
  const [was, now, stored] = [before, after, record] as Fields[];
  const old = (field: string) => (was[field] === undefined ? stored[field] : was[field]);
  const sent = new Set(
    Object.keys(now)
      .filter((field) => now[field] !== undefined && text(now[field]) !== text(old(field)))
      .flatMap((field) => groupOf(field, together))
      .filter((field) => now[field] !== undefined),
  );
  const pick = (from: (field: string) => unknown) => Object.fromEntries([...sent].map((field) => [field, from(field)]));
  return { changes: pick((field) => now[field]), base: pick((field) => stored[field] ?? null), together };
}

export const isEmpty = ({ changes }: Edit) => Object.keys(changes).length === 0;

/** Goes over the colleague's change of these fields, now that it was seen. */
export const keepMine = (edit: Edit, moved: readonly string[], current: object): Edit => ({
  ...edit,
  base: { ...edit.base, ...Object.fromEntries(moved.map((field) => [field, (current as Fields)[field] ?? null])) },
});

/** Leaves these fields, and those that go with them, as the colleague put them. */
export function keepTheirs(edit: Edit, moved: readonly string[]): Edit {
  const left = new Set(moved.flatMap((field) => groupOf(field, edit.together)));
  const rest = (fields: Fields) => Object.fromEntries(Object.entries(fields).filter(([field]) => !left.has(field)));
  return { ...edit, changes: rest(edit.changes), base: rest(edit.base) };
}
