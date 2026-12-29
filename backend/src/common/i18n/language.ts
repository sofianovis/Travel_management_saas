import { AsyncLocalStorage } from 'node:async_hooks';
import type { NextFunction, Request, Response } from 'express';

/**
 * The language of what the API writes (roadmap step 16, French).
 *
 * The app sends the language of the open page in `Accept-Language`, so a
 * message always matches the page showing it, before sign-in and in support
 * sessions too. Arabic is the default. Texts are written in both languages
 * where they are used:
 *
 * - `say(ar, fr)` while answering a request: `throw new NotFoundException(say('…', '…'))`;
 * - `later(ar, fr)` for what is defined once, when the file loads (validation
 *   decorators, constants): it gives a function, called for each request;
 * - `inBoth(() => say(…))` for texts that are stored and read by colleagues
 *   using either language (activity log, notes of automatic payments).
 */
export const LANGUAGES = ['ar', 'fr'] as const;
export type Language = (typeof LANGUAGES)[number];

/** A text whose language is chosen when it is called. */
export type Text = () => string;

const requestLanguage = new AsyncLocalStorage<Language>();

export const say = (ar: string, fr: string): string => (requestLanguage.getStore() === 'fr' ? fr : ar);

export const later =
  (ar: string, fr: string): Text =>
  () =>
    say(ar, fr);

/** Runs `fn` with its texts in `language` (e.g. an email, written in the account's language). */
export const inLanguage = <T>(language: Language, fn: () => T): T => requestLanguage.run(language, fn);

/** The language of the request under way (Arabic outside a request). */
export const currentLanguage = (): Language => requestLanguage.getStore() ?? 'ar';

export const inBoth = (text: Text): Record<Language, string> => ({
  ar: inLanguage('ar', text),
  fr: inLanguage('fr', text),
});

/** Express middleware: the rest of the request runs in the caller's language. */
export function useRequestLanguage(req: Request, _res: Response, next: NextFunction) {
  requestLanguage.run(req.acceptsLanguages(...LANGUAGES) === 'fr' ? 'fr' : 'ar', next);
}
