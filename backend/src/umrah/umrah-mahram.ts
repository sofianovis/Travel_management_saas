/**
 * The mahram of a pilgrim (phase 2, piece 4, step B): someone registered on
 * the same programme, and what they are to the pilgrim. For a minor, the
 * adult they travel with.
 *
 * No written rule was found (docs/PHASE_2_UMRAH.md), so nothing here refuses a
 * booking: each agency chooses for whom its staff are warned, and the site
 * shows it (frontend: lib/umrah/mahram.ts).
 */

/** For whom an agency is warned when no mahram is chosen. */
export const MAHRAM_RULES = ['women_minors', 'minors', 'never'] as const;

/**
 * What the mahram is to the pilgrim. The women's relations are for minors.
 * Kept when the mahram withdraws: a relation without a person says that
 * another one is to be chosen.
 */
export const MAHRAM_RELATIONS = [
  'husband',
  'father',
  'son',
  'brother',
  'grandfather',
  'grandson',
  'uncle',
  'nephew',
  'father_in_law',
  'son_in_law',
  'mother',
  'grandmother',
  'sister',
  'aunt',
  'guardian',
  'other',
] as const;
