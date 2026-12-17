import type ar from "@/messages/ar";
import type { Language, LOCALES } from "./config";

/** The Arabic texts are the reference: their keys and `{values}` are what the code is checked against. */
export type Messages = typeof ar;

declare module "use-intl" {
  interface AppConfig {
    Messages: Messages;
    Locale: (typeof LOCALES)[Language];
  }
}

/** The texts of one language, loaded only when asked for: a page carries its own language alone. */
export async function loadMessages(language: Language): Promise<Messages> {
  if (language === "ar") return (await import("@/messages/ar")).default;
  // Same keys (checked by Translation) and same values (checked by npm run check:messages).
  return (await import("@/messages/fr")).default as unknown as Messages;
}
