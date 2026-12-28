"use client";

import { useState } from "react";
import { useTranslations } from "use-intl";
import { ENTRIES, type Entry } from "@/components/entries/entries";
import { EntryWindows } from "@/components/entries/EntryWindows";
import { Button } from "@/components/ui/button";
import { cn } from "cn";

/** The four entries staff make most, opened without leaving the page. */
export function QuickEntries() {
  const t = useTranslations("dashboard.entries");
  const [open, setOpen] = useState<Entry | null>(null);
  return (
    <>
      <div role="group" aria-label={t("label")} className="mb-6 grid grid-cols-4 gap-2 sm:gap-4">
        {ENTRIES.map(({ entry, icon: Icon }, i) => (
          <Button
            key={entry}
            variant={i === 0 ? "default" : "outline"}
            onClick={() => setOpen(entry)}
            aria-label={t(`${entry}Label`)}
            className={cn(
              "h-auto min-w-0 flex-col gap-1.5 rounded-2xl px-1 py-3 text-xs whitespace-normal sm:flex-row sm:gap-2 sm:py-4 sm:text-base [&_svg]:size-6!",
              i > 0 && "bg-card",
            )}
          >
            <Icon aria-hidden /> {t(entry)}
          </Button>
        ))}
      </div>
      <EntryWindows entry={open} onClose={() => setOpen(null)} />
    </>
  );
}
