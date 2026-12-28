"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { SlidersHorizontal } from "lucide-react";
import { useTranslations } from "use-intl";
import { Button } from "@/components/ui/button";
import { cn } from "cn";

/**
 * What is above a list. On phones the search stays at the top while the list
 * scrolls, and the filters open with one button that says how many are on.
 * Put it straight in the list's section, which must not hide its overflow
 * ("overflow-clip" is fine), or the search cannot stay.
 */
export function ListFilters({
  search,
  choices,
  active,
  phoneOnly = false,
  children,
}: {
  /** The SearchInput. */
  search: ReactNode;
  /** The quick choice always in view (ChoiceButtons). */
  choices?: ReactNode;
  /** How many of the filters below are on. */
  active: number;
  /** Nothing but what wider screens have elsewhere: sorting, exporting. */
  phoneOnly?: boolean;
  /** The other filters. */
  children: ReactNode;
}) {
  const t = useTranslations("common.list");
  const [open, setOpen] = useState(false);
  // Opened from the middle of the list: the filters are at its start, above the screen.
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open && panel.current && panel.current.getBoundingClientRect().top < 64) panel.current.scrollIntoView({ block: "start" });
  }, [open]);
  return (
    // On phones these boxes are not there for the layout ("contents"): each part is a line of the list's section.
    <div className="max-md:contents md:space-y-3 md:border-b md:border-gray-100 md:bg-muted/50 md:px-5 md:py-3">
      <div className="max-md:contents md:flex md:flex-wrap md:items-center md:justify-between md:gap-4">
        <div className="flex items-center gap-2 max-md:sticky max-md:top-0 max-md:z-20 max-md:border-b max-md:bg-card max-md:px-3 max-md:py-2 md:order-last md:max-w-96 md:min-w-60 md:flex-1">
          {search}
          <Button
            type="button"
            variant={active > 0 ? "chosen" : "outline"}
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            className="px-3 md:hidden"
          >
            <SlidersHorizontal aria-hidden /> {active > 0 ? t("filtersOn", { count: active }) : t("filters")}
          </Button>
        </div>
        {choices && <div className="max-md:px-3 max-md:py-2">{choices}</div>}
      </div>
      <div
        ref={panel}
        className={cn(
          "flex flex-wrap items-center gap-2 max-md:scroll-mt-14 max-md:border-y max-md:border-gray-100 max-md:bg-muted/50 max-md:p-3 max-md:[&_[data-slot=select-trigger]]:h-10",
          !open && "max-md:hidden",
          phoneOnly && "md:hidden",
        )}
      >
        {children}
      </div>
    </div>
  );
}
