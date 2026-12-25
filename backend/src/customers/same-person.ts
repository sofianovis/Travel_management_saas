/**
 * Whether a line of an import may be a customer the agency already has, when
 * no passport or national number proves it (phase 2, piece 1, step C). It only
 * warns: staff decide, because two people can share a name.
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
  return (name ?? '')
    .normalize('NFKD')
    .replace(/[\p{M}\u0640]/gu, '') // accents, hamzas, vowel marks and the Arabic stretch
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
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
export function maybeSamePerson(a: Person, b: Person): boolean {
  const sameName = (x: string | null | undefined, y: string | null | undefined) => nameKey(x) !== '' && nameKey(x) === nameKey(y);
  if (!sameName(a.name, b.name) && !sameName(a.nameLatin, b.nameLatin)) return false;
  if (a.dateOfBirth && b.dateOfBirth) return a.dateOfBirth === b.dateOfBirth;
  if (phoneKey(a.phone) && phoneKey(b.phone)) return phoneKey(a.phone) === phoneKey(b.phone);
  return true;
}
