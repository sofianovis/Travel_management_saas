"use client";

import { useState, type ReactNode } from "react";
import { useTranslations } from "use-intl";
import { useBarHeight } from "@/components/data/use-bar-height";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "cn";
import type { ProgrammeTab } from "./umrah-utils";

/**
 * The names of the tabs, which stay at the top of the screen, and the open tab
 * under them. A list of many pilgrims takes a moment to draw: the tab pressed
 * is marked at once, before its content is there.
 */
export function ProgrammeTabs({
  tab,
  onOpen,
  bookings,
  pilgrims,
  followUp,
  beside,
  children,
}: {
  /** The one whose content is shown. */
  tab: ProgrammeTab;
  onOpen: (tab: ProgrammeTab) => void;
  /** How many of each. */
  bookings: number;
  pilgrims: number;
  /** The agency follows steps (visas, insurance...). */
  followUp: boolean;
  /** At the other end of the bar. */
  beside: ReactNode;
  /** One TabsContent for each tab. */
  children: ReactNode;
}) {
  const t = useTranslations("umrah.package");
  const bar = useBarHeight();
  const [marked, setMarked] = useState(tab);
  const [shown, setShown] = useState(tab);
  if (shown !== tab) {
    setShown(tab);
    setMarked(tab);
  }
  const tabs: ReadonlyArray<{ value: ProgrammeTab; label: string }> = [
    { value: "bookings", label: t("tabs.bookings", { count: bookings }) },
    { value: "manifest", label: t("tabs.manifest", { count: pilgrims }) },
    ...(followUp ? [{ value: "followUp" as const, label: t("tabs.followUp") }] : []),
    { value: "rooms", label: t("tabs.rooms") },
    { value: "offer", label: t("tabs.offer") },
    { value: "print", label: t("tabs.print") },
  ];
  const open = (next: string) => {
    setMarked(next as ProgrammeTab);
    onOpen(next as ProgrammeTab);
  };
  /** Pressed another, then back before it was drawn: for Radix this one never closed, and it says nothing. */
  const comeBack = (value: ProgrammeTab) => {
    if (value === tab && marked !== tab) open(value);
  };
  return (
    <Tabs value={tab} onValueChange={open} className="gap-0">
      <div ref={bar} className="sticky top-(--page-top) z-20 flex items-center justify-between gap-4 border-b bg-gray-50 px-3 py-2 md:px-4">
        {/* Without room for all of them, the tabs take two lines instead of leaving the screen. */}
        <TabsList className="flex-wrap justify-start gap-1 bg-transparent p-0 group-data-horizontal/tabs:h-auto" aria-label={t("sections")}>
          {tabs.map(({ value, label }) => (
            <TabsTrigger
              key={value}
              value={value}
              onClick={() => comeBack(value)}
              onFocus={() => comeBack(value)}
              className={cn(
                "px-2.5 py-1",
                value === marked
                  ? "bg-gray-800 text-white hover:text-white data-active:bg-gray-800 data-active:text-white"
                  : "data-active:bg-transparent group-data-[variant=default]/tabs-list:data-active:shadow-none",
              )}
            >
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
        {beside}
      </div>
      {children}
    </Tabs>
  );
}
