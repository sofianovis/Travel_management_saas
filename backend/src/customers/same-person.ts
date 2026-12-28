import { fold } from '../common/search-text.js';

/**
 * Whether someone being added (a line of an import, a new file) may be a
 * customer the agency already has, when no passport or national number proves
 * it (phase 2, piece 1, step C). It only warns: staff decide, because two
 * people can share a name.
 */
export interface Person {
  name?: string | null;
  nameLatin?: string | null;
  phone?: string | null;
  /** "YYYY-MM-DD". */
  dateOfBirth?: string | null;
}

/**
 * A name reduced to what identifies it: "Ben-Ali Karim" and "KARIM BEN ALI" give
 * the same key, and so do the usual spellings of an Arabic name (أحمد / احمد,
 * فاطمة / فاطمه, منى / مني). "" for a missing name.
 */
export function nameKey(name: string | null | undefined): string {
  return fold(name ?? '')
    .toUpperCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .sort()
    .join(' ');
}

/** The last nine digits: "+213 550 11 22 33" and "0550112233" are the same number. */
const phoneKey = (phone: string | null | undefined) => (phone ?? '').replace(/\D/g, '').slice(-9);

/**
 * The same name, and nothing that says otherwise: the birth dates decide when
 * both are known, else the phones, else the name alone is enough to warn.
 */
export const maybeSamePerson = (a: Person, b: Person): boolean => samePersonAs(a)(b);

/** The same test for a whole list of customers: what identifies `a` is worked out once. */
export function samePersonAs(a: Person): (b: Person) => boolean {
  const [name, nameLatin, phone] = [nameKey(a.name), nameKey(a.nameLatin), phoneKey(a.phone)];
  return (b) => {
    const sameName = (name !== '' && name === nameKey(b.name)) || (nameLatin !== '' && nameLatin === nameKey(b.nameLatin));
    if (!sameName) return false;
    if (a.dateOfBirth && b.dateOfBirth) return a.dateOfBirth === b.dateOfBirth;
    if (phone && phoneKey(b.phone)) return phone === phoneKey(b.phone);
    return true;
  };
}
