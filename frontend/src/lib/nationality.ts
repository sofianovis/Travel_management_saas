const ALGERIAN = new Set(["جزائري", "جزائرية", "algérien", "algérienne", "algerien", "algerienne"]);

/**
 * Nationality is typed text. The form fills in "Algerian" in the language of
 * the person typing; this finds it in either, to show it in the reader's.
 */
export const isAlgerian = (stored: string | null): boolean => stored !== null && ALGERIAN.has(stored.trim().toLowerCase());
