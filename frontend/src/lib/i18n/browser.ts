import { createTranslator } from "use-intl/core";
import { LANGUAGE_COOKIE, LOCALES, toLanguage, type Language } from "./config";
import type { Messages } from "./messages";

/**
 * Texts for code that runs outside React, in the browser only: form rules,
 * API errors, toasts. Components use `useTranslations` instead.
 *
 * One language per page load: changing it reloads the page. Never use `tr`
 * while rendering: the server renders several people's pages at once, so it
 * has no single current language there.
 */
type Translator = ReturnType<typeof createTranslator<Messages>>;

let translator: Translator | null = null;

/** Called once by AppProviders, before any other component's effects. */
export function setBrowserMessages(language: Language, messages: Messages) {
  translator = createTranslator({ locale: LOCALES[language], messages });
}

export const tr = ((...args: Parameters<Translator>) => (translator ? translator(...args) : String(args[0]))) as Translator;

/** Language of the page now open. */
export const currentLanguage = (): Language => toLanguage(document.documentElement.lang);

/** `useMoney` for code outside React. */
export const trMoney = (value: number) => tr("common.money", { amount: value.toLocaleString(LOCALES[currentLanguage()]) });

/** Remembers the language in this browser and loads the page again in it. */
export function openInLanguage(language: Language) {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${LANGUAGE_COOKIE}=${language}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
  // Blocked cookies would otherwise bring back the same page, again and again.
  if (document.cookie.includes(`${LANGUAGE_COOKIE}=${language}`)) window.location.reload();
}
