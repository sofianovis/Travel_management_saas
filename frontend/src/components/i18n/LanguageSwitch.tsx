"use client";

import { Languages } from "lucide-react";
import { cn } from "cn";
import { useOtherLanguage } from "./use-other-language";

/** Changes to the other language. Its name is written in that language, for people who do not read this one. */
export function LanguageSwitch({ className }: { className?: string }) {
  const { language, name, saving, change } = useOtherLanguage();
  return (
    <button
      type="button"
      lang={language}
      onClick={change}
      disabled={saving}
      className={cn(
        "flex items-center justify-center gap-2 rounded-lg px-3 py-1.5 text-sm font-bold focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-60",
        className,
      )}
    >
      <Languages size={18} aria-hidden />
      {name}
    </button>
  );
}
