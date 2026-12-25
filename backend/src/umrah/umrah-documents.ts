/**
 * What a pilgrim's file must hold (phase 2, piece 4, step C). Each agency
 * chooses among these; the site works out what is missing (frontend:
 * lib/umrah/documents.ts) and shows it. Nothing here refuses a booking: staff
 * often register someone before the papers arrive.
 *
 * In the order they are shown and stored.
 */
export const PILGRIM_DOCUMENTS = [
  /** The passport's number, and that it is not about to be replaced. */
  'passport',
  'passport_scan',
  /** Valid 6 months after the trip. */
  'passport_validity',
  'photo',
  /** A meningitis vaccine accepted on the day the group lands. */
  'vaccine',
  /** The certificate itself. Saudi Arabia does not ask it of travellers from Algeria. */
  'vaccine_scan',
  /** Signed on paper: ticked by staff. */
  'contract',
  /** Of a minor who travels without father or mother: ticked by staff. No official text was found. */
  'parental_consent',
] as const;

/** Ticked or not by staff; undefined when nothing changes. A tick keeps the day and the person of its first time. */
export const tick = (on: boolean | undefined, since: Date | null, userId: string): { at: Date | null; by: string | null } | undefined =>
  on === undefined || on === (since !== null) ? undefined : on ? { at: new Date(), by: userId } : { at: null, by: null };
