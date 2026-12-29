import { useMemo, useState } from "react";
import type { ImportField } from "@/lib/import/fields";
import { inGroup, review, type DraftLine, type LineGroup } from "@/lib/import/review";
import { useMatches, type AskMatches } from "./use-matches";

/**
 * People read from a file or from photos, until they are customers: corrected
 * by staff and compared with the agency's customers (`ask`). `required`:
 * fields a line cannot be saved without, besides a name.
 */
export function useDraftLines<L extends DraftLine>(required: readonly ImportField[], ask: AskMatches) {
  const [lines, setLines] = useState<L[]>([]);
  const { answers, failed: checkFailed, askAgain } = useMatches(lines, ask);
  const reviewed = useMemo(() => review(lines, answers, required), [lines, answers, required]);

  const change = (id: number, edit: (line: L) => L) => setLines((all) => all.map((line) => (line.id === id ? edit(line) : line)));
  const count = (group: LineGroup) => reviewed.filter(({ status }) => inGroup(group, status)).length;
  return {
    lines,
    setLines,
    reviewed,
    change,
    counts: { todo: count("todo"), ready: count("ready"), out: count("out"), saved: count("saved") },
    /** Lines ready to be sent now, their search for a known customer done. */
    sendable: reviewed.filter(({ status }) => status === "ready").length,
    /** Work that leaving would lose. */
    unsaved: reviewed.some(({ status }) => status === "reading" || inGroup("todo", status) || inGroup("ready", status)),
    checkFailed,
    askAgain,
  };
}

export type DraftLines<L extends DraftLine = DraftLine> = ReturnType<typeof useDraftLines<L>>;
