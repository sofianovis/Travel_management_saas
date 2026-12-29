import { api } from "@/lib/api/client";
import { getSessionSnapshot, updateSessionUser } from "@/lib/session";
import { currentLanguage, openInLanguage } from "./browser";
import { LANGUAGES, type Language } from "./config";

/** A language picked before signing in, waiting to be saved to the account. */
const PICKED_KEY = "picked_language";

async function saveToAccount(language: Language) {
  await api.patch("/auth/language", { language });
  const state = getSessionSnapshot();
  if (state.status === "signedIn") updateSessionUser({ ...state.user, language });
}

/**
 * The user picked a language: saved to their account when signed in, then the
 * page opens again in it. In a support session only this browser changes,
 * never the language of the user being helped.
 */
export async function chooseLanguage(language: Language) {
  const state = getSessionSnapshot();
  if (state.status !== "signedIn") sessionStorage.setItem(PICKED_KEY, language);
  else if (!state.support) await saveToAccount(language);
  openInLanguage(language);
}

/**
 * Once per sign-in: a language just picked on the sign-in page goes to the
 * account; otherwise the page follows the account's language, so it is the
 * same on every device and on a computer shared with colleagues.
 */
export async function followAccountLanguage() {
  const state = getSessionSnapshot();
  if (state.status !== "signedIn" || state.support) return;

  const picked = LANGUAGES.find((language) => language === sessionStorage.getItem(PICKED_KEY));
  sessionStorage.removeItem(PICKED_KEY);
  const saved = state.user.language;
  if (picked) {
    // Not worth an error message: this browser keeps the choice anyway.
    if (picked !== saved) await saveToAccount(picked).catch(() => {});
  } else if (saved && saved !== currentLanguage()) {
    openInLanguage(saved);
  }
}
