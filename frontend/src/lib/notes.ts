import { useLocale } from "use-intl";
import type { FinanceTransaction } from "./api/types";
import { LOCALES, type Language } from "./i18n/config";

type Noted = Pick<FinanceTransaction, "notes" | "notesFr">;

/**
 * A ledger entry's notes in `language`. The app writes the notes of automatic
 * entries in both languages; notes typed by staff, and automatic ones from
 * before French existed, have only one text.
 */
export const notesIn = (language: Language, entry: Noted) => (language === "fr" && entry.notesFr) || entry.notes;

/** `notesIn` the language being read or printed. */
export function useNotes() {
  const language = useLocale() === LOCALES.fr ? "fr" : "ar";
  return (entry: Noted) => notesIn(language, entry);
}
