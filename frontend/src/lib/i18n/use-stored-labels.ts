import { useTranslations } from "use-intl";
import { RELATION_KEYS } from "../family";
import { TAG_KEYS } from "../forms/customer";

/** How the form fills in or staff write "Algerian", in either language. */
const ALGERIAN = new Set(["جزائري", "جزائرية", "algérien", "algérienne", "algerien", "algerienne"]);

/**
 * Names for values stored as text: family relations and customer tags (always
 * in Arabic) and the usual nationality. The stored text is shared by
 * everyone in the agency; only what is shown is translated.
 * Anything not on our lists is shown as it was written.
 */
export function useStoredLabels() {
  const t = useTranslations("labels");
  const relationKeys: Record<string, (typeof RELATION_KEYS)[keyof typeof RELATION_KEYS] | undefined> = RELATION_KEYS;
  const tagKeys: Record<string, (typeof TAG_KEYS)[keyof typeof TAG_KEYS] | undefined> = TAG_KEYS;
  return {
    /** "Algerian" in the reader's language, whoever typed it. */
    nationality: (stored: string | null) => (stored && ALGERIAN.has(stored.trim().toLowerCase()) ? t("nationality.algerian") : stored),
    /** "Relative" when no relation was recorded. */
    relation: (stored: string | null) => {
      if (!stored) return t("familyRelation.relative");
      const key = relationKeys[stored];
      return key ? t(`familyRelation.${key}`) : stored;
    },
    tag: (stored: string) => {
      const key = tagKeys[stored];
      return key ? t(`customerTag.${key}`) : stored;
    },
  };
}
