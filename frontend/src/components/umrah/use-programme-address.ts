"use client";

import { useSearchParams } from "next/navigation";
import { oneOf, replaceQuery, useSearchText } from "@/lib/list-params";
import type { FilesFilter } from "./Manifest";
import type { ProgrammeTab } from "./umrah-utils";

const TABS = ["bookings", "manifest", "followUp", "rooms", "offer", "print"] as const satisfies readonly ProgrammeTab[];

interface Shown {
  tab: ProgrammeTab;
  /** What is searched in the bookings, or among the pilgrims. */
  search: string;
  /** Only the bookings with a late payment. */
  late: boolean;
  files: FilesFilter | null;
  /** Only the pilgrims who still need a mahram or a companion. */
  alone: boolean;
}

const read = (query: Pick<URLSearchParams, "get">): Shown => ({
  tab: oneOf(query.get("tab"), TABS, "bookings"),
  search: query.get("q") ?? "",
  late: query.get("late") === "1",
  files: oneOf<FilesFilter, "">(query.get("files"), ["complete", "incomplete"], "") || null,
  alone: query.get("alone") === "1",
});

/** Changes a part of the address. The rest is read from it, not from the page, which may still be drawing the last change. */
function change(next: Partial<Shown>) {
  const { tab, search, late, files, alone } = { ...read(new URLSearchParams(location.search)), ...next };
  replaceQuery({
    ...(tab !== "bookings" && { tab }),
    ...(search && { q: search }),
    ...(late && { late: "1" }),
    ...(files && { files }),
    ...(alone && { alone: "1" }),
  });
}

/**
 * The open tab of a programme, with its search and filter, kept in the page's
 * address: a reload, the Back button or a link sent to a colleague shows the
 * same thing. Another tab starts without any.
 */
export function useProgrammeAddress() {
  const shown = read(useSearchParams());
  const [text, setText] = useSearchText(shown.search, (search) => change({ search }));

  return {
    ...shown,
    /** As typed: the lists are already here, and follow every letter. */
    text,
    setText,
    filter: (next: Partial<Pick<Shown, "late" | "files" | "alone">>) => change(next),
    open: (tab: ProgrammeTab, files: FilesFilter | null = null) => {
      setText("");
      change({ tab, search: "", late: false, files, alone: false });
    },
  };
}
