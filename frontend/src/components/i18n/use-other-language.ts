import { useState } from "react";
import { useLocale, useTranslations } from "use-intl";
import { toast } from "sonner";
import { errorMessage } from "@/lib/api/client";
import { chooseLanguage } from "@/lib/i18n/choice";
import { LANGUAGE_NAMES, LANGUAGES, LOCALES } from "@/lib/i18n/config";

/** The language not in use: its name as its own speakers write it, and the change to it. */
export function useOtherLanguage() {
  const t = useTranslations("shell.language");
  const locale = useLocale();
  const [saving, setSaving] = useState(false);
  const language = LANGUAGES.find((one) => LOCALES[one] !== locale)!;

  const change = async () => {
    setSaving(true);
    try {
      await chooseLanguage(language);
    } catch (error) {
      toast.error(errorMessage(error, t("saveFailed")));
    }
    setSaving(false);
  };

  return { language, name: LANGUAGE_NAMES[language], saving, change };
}
