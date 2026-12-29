/**
 * How a typed text finds a record. The search on top of every page uses this
 * copy, the lists the server's (backend: common/search-text.ts): change both
 * together.
 */

/** U+0660-0669 and U+06F0-06F9: digits as Arabic and Persian keyboards type them. */
export const westernDigits = (text: string) => text.replace(/[٠-٩۰-۹]/g, (digit) => String(digit.charCodeAt(0) & 15));

/**
 * A text without what people write differently: accents, hamzas, vowel marks,
 * the Arabic stretch, capitals. "أسماء" and "اسماء", "فاطمة" and "فاطمه",
 * "منى" and "مني", "Mourád" and "MOURAD" become the same.
 */
export const fold = (text: string): string =>
  westernDigits(text)
    .normalize("NFKD")
    .replace(/[\p{M}\u0640]/gu, "")
    .replace(/ٱ/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .toLowerCase();

const wordsOf = (text: string) =>
  fold(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

const PHONE_LIKE = /^[+\d\s().-]+$/;
/** Fewer digits than this would find nearly every number. */
const MIN_PHONE_DIGITS = 3;

const digitsOf = (phone: string) => phone.replace(/\D/g, "");
/** Without its country or its first 0: "+213 550 11", "00213 55011" and "0550 11" all start the same number. */
const localDigits = (digits: string) => digits.replace(/^(00213|213|0)/, "");

/** Whether typed digits are a part of a stored number as it is written, or the start of it written another way. */
function inPhone(typed: string, phone: string): boolean {
  const digits = digitsOf(westernDigits(phone));
  const local = localDigits(digits);
  if (digits.includes(typed) || `0${local}`.includes(typed)) return true;
  const start = localDigits(typed);
  return start !== "" && start !== typed && local.startsWith(start);
}

/**
 * A test for the records a typed text finds: every word of it, in any order,
 * is somewhere in the texts; or it is a part of one of the phone numbers,
 * however either is written. Nothing typed finds nothing.
 */
export function textMatcher(term: string) {
  const words = wordsOf(term);
  const typed = westernDigits(term).trim();
  const digits = PHONE_LIKE.test(typed) ? digitsOf(typed) : "";
  return (texts: ReadonlyArray<string | null | undefined>, phones: ReadonlyArray<string | null | undefined> = []): boolean => {
    if (words.length === 0) return false;
    if (digits.length >= MIN_PHONE_DIGITS && phones.some((phone) => phone && inPhone(digits, phone))) return true;
    const text = texts.map((value) => (value ? fold(value) : "")).join("\n");
    return words.every((word) => text.includes(word));
  };
}

/**
 * The first `max` results, each list keeping its places: one is taken from
 * each in turn, so ten customers never hide a booking. The lists stay whole
 * and in their order.
 */
export function shareOut<T>(lists: ReadonlyArray<readonly T[]>, max: number): T[] {
  const taken = lists.map(() => 0);
  for (let left = max, before = -1; left > 0 && left !== before;) {
    before = left;
    lists.forEach((list, i) => {
      if (left > 0 && taken[i] < list.length) {
        taken[i]++;
        left--;
      }
    });
  }
  return lists.flatMap((list, i) => list.slice(0, taken[i]));
}
