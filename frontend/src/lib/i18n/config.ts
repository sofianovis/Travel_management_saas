/**
 * The app's languages (roadmap step 16). Arabic is the default; each user
 * chooses their own (User.language on the server).
 *
 * The browser keeps the choice in a cookie, which the server reads to send
 * the page in the right language and direction from the first paint. The URL
 * stays the same in both languages, so a shared link opens in the reader's own.
 *
 * Texts are in src/messages/<language>/, one file per area.
 */
export const LANGUAGES = ["ar", "fr"] as const;
export type Language = (typeof LANGUAGES)[number];

export const DEFAULT_LANGUAGE: Language = "ar";
export const LANGUAGE_COOKIE = "lang";

/** Each language by its own name, readable to those who need it. */
export const LANGUAGE_NAMES: Record<Language, string> = { ar: "العربية", fr: "Français" };

export const DIRECTIONS: Record<Language, "rtl" | "ltr"> = { ar: "rtl", fr: "ltr" };

/** Number and plural rules as used in Algeria (both write 0-9). */
export const LOCALES = { ar: "ar-DZ", fr: "fr-DZ" } as const satisfies Record<Language, string>;

export const TIME_ZONE = "Africa/Algiers";

export const toLanguage = (value: string | null | undefined): Language => LANGUAGES.find((language) => language === value) ?? DEFAULT_LANGUAGE;
