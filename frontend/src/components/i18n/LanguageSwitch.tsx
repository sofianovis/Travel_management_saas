"use client";

import { useState } from "react";
import { Languages } from "lucide-react";
import { useLocale, useTranslations } from "use-intl";
import { toast } from "sonner";
import { errorMessage } from "@/lib/api/client";
import { chooseLanguage } from "@/lib/i18n/choice";
import { LANGUAGE_NAMES, LANGUAGES, LOCALES } from "@/lib/i18n/config";
import { cn } from "cn";

/** Changes to the other language. Its name is written in that language, for people who do not read this one. */
export function LanguageSwitch({ className }: { className?: string }) {
  const t = useTranslations("shell.language");
  const locale = useLocale();
  const [saving, setSaving] = useState(false);
  const other = LANGUAGES.find((language) => LOCALES[language] !== locale)!;

  const change = async () => {
    setSaving(true);
    try {
      await chooseLanguage(other);
    } catch (error) {
      toast.error(errorMessage(error, t("saveFailed")));
    }
    setSaving(false);
  };

  return (
    <button
      type="button"
      lang={other}
      onClick={change}
      disabled={saving}
      className={cn(
        "flex items-center justify-center gap-2 rounded-lg px-3 py-1.5 text-sm font-bold focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-60",
        className,
      )}
    >
      <Languages size={18} aria-hidden />
      {LANGUAGE_NAMES[other]}
    </button>
  );
}
