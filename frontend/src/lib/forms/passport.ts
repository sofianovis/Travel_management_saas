import type { PassportField, PassportReading } from "../api/types";

/** The order of the fields on screen: what is proven first, then what has to be compared. */
export const PASSPORT_FIELDS = [
  "passport",
  "passportExpiry",
  "dateOfBirth",
  "lastNameLatin",
  "firstNameLatin",
  "gender",
  "nationality",
] as const satisfies readonly PassportField[];

export type PassportValues = Record<PassportField, string>;

/**
 * What a passport reading may put in the customer form. A doubtful value is
 * left out: staff type it themselves. `algerian` is the word the form uses
 * for "DZA", in the language of the page; other countries keep their code.
 */
export function trustedValues(reading: PassportReading, algerian: string): Partial<PassportValues> {
  const values: Partial<PassportValues> = {};
  for (const field of PASSPORT_FIELDS) {
    const { value, trust } = reading[field];
    if (value === null || trust === "doubtful") continue;
    values[field] = field === "nationality" && value === "DZA" ? algerian : value;
  }
  return values;
}

const plain = (value: string) => value.trim().replace(/\s+/g, " ").toUpperCase();

/** The same value, whatever the spaces and capitals. */
export const sameValue = (a: string, b: string) => plain(a) === plain(b);

/** The form when a photo has just been read. */
export type FormState = {
  current: PassportValues;
  /** What the form started with: a new form's defaults, or the saved customer. */
  starting: PassportValues;
  /** A new customer: the starting values are only suggestions. */
  isNew: boolean;
  /** What earlier photos wrote. */
  written: Partial<PassportValues>;
};

/**
 * What a photo changes in the form (`read`: its trusted values, none when it
 * could not be read), and what it then has written.
 *
 * - What an earlier photo wrote is taken back first, unless someone changed it
 *   since: that photo may be another person's, and one passport's number must
 *   never end up beside another's name.
 * - Then only empty fields and suggestions are filled. A value typed by
 *   someone or already saved is never overwritten: the screen shows both.
 */
export function applyReading(read: Partial<PassportValues>, { current, starting, isNew, written }: FormState) {
  const changes: Partial<PassportValues> = {};
  const nowWritten: Partial<PassportValues> = {};
  for (const field of PASSPORT_FIELDS) {
    const kept = written[field] !== undefined && current[field] === written[field] ? starting[field] : current[field];
    const free = kept.trim() === "" || (isNew && kept === starting[field]);
    const value = read[field];
    if (free && value !== undefined) nowWritten[field] = value;
    const next = nowWritten[field] ?? kept;
    if (next !== current[field]) changes[field] = next;
  }
  return { changes, written: nowWritten };
}
