import type { Metadata } from "next";
import { cookies } from "next/headers";
import { createTranslator } from "use-intl/core";
import { LANGUAGE_COOKIE, LOCALES, toLanguage, type Language } from "./config";
import { loadMessages, type Messages } from "./messages";

/** For server components: the reader's language, from the cookie. */
export async function requestLanguage(): Promise<Language> {
  return toLanguage((await cookies()).get(LANGUAGE_COOKIE)?.value);
}

/** For server components: the texts in the reader's language. */
export async function serverTranslator() {
  const language = await requestLanguage();
  return createTranslator({ locale: LOCALES[language], messages: await loadMessages(language) });
}

type TitleKey = `shell.nav.${keyof Messages["shell"]["nav"]}` | `common.titles.${keyof Messages["common"]["titles"]}` | "umrahFlights.title";

/** A page's `generateMetadata`: its browser tab title in the reader's language. */
export const pageTitle = (key: TitleKey) => async (): Promise<Metadata> => ({ title: (await serverTranslator())(key) });
