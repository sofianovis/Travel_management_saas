import { useMemo, useState } from "react";
import { toast } from "sonner";
import { useTranslations } from "use-intl";
import { api, errorMessage } from "@/lib/api/client";
import { queryKeys, useInvalidate } from "@/lib/api/queries";
import type { ImportResult, ImportSource } from "@/lib/api/types";
import type { ImportField } from "@/lib/import/fields";
import { inRequests, toImportRow } from "@/lib/import/lines";
import { inGroup, review, type DraftLine, type LineGroup } from "@/lib/import/review";
import { useMatches } from "./use-matches";

/**
 * The lines of an import until they are customers: corrected by staff,
 * compared with the agency's customers, then saved. `required`: fields a line
 * cannot be saved without, besides a name.
 */
export function useImportLines<L extends DraftLine>(source: ImportSource, required: readonly ImportField[]) {
  const t = useTranslations("imports");
  const invalidate = useInvalidate();
  const [lines, setLines] = useState<L[]>([]);
  const [saving, setSaving] = useState<{ done: number; total: number } | null>(null);
  const { answers, failed: checkFailed, askAgain } = useMatches(lines);
  const reviewed = useMemo(() => review(lines, answers, required), [lines, answers, required]);

  const change = (id: number, edit: (line: L) => L) => setLines((all) => all.map((line) => (line.id === id ? edit(line) : line)));

  /** Saves the lines that are ready. Those the API refuses stay here with the reason. */
  const save = async () => {
    const ready = reviewed.filter(({ status }) => status === "ready").map(({ line }) => line);
    if (saving || ready.length === 0) return;
    let done = 0;
    let added = 0;
    setSaving({ done, total: ready.length });
    try {
      for (const rows of inRequests(ready.map((line) => toImportRow(line.values, line.fileId ? { passportFileId: line.fileId } : {})))) {
        const answer = await api.post<{ rows: ImportResult[] }>("/customers/import", { source, rows });
        const results = new Map(answer.rows.map((result, i) => [ready[done + i].id, result]));
        setLines((all) => all.map((line) => withResult(line, results.get(line.id))));
        added += answer.rows.filter(({ status }) => status === "created").length;
        done += rows.length;
        setSaving({ done, total: ready.length });
      }
      if (added > 0) toast.success(t("save.done", { count: added }));
      if (added < done) toast.warning(t("save.refused", { count: done - added }));
    } catch (error) {
      // The answer may be lost after the customers were saved: asking again below finds them.
      toast.error(errorMessage(error, t("save.failed")));
    } finally {
      setSaving(null);
      askAgain();
      void invalidate(queryKeys.customers);
    }
  };

  const count = (group: LineGroup) => reviewed.filter(({ status }) => inGroup(group, status)).length;
  return {
    lines,
    setLines,
    reviewed,
    change,
    counts: { todo: count("todo"), ready: count("ready"), out: count("out"), saved: count("saved") },
    /** Lines ready to be sent now, their search for a known customer done. */
    sendable: reviewed.filter(({ status }) => status === "ready").length,
    /** Work that leaving the page would lose. */
    unsaved: reviewed.some(({ status }) => status === "reading" || inGroup("todo", status) || inGroup("ready", status)),
    saving,
    save,
    checkFailed,
    askAgain,
  };
}

export type ImportLines<L extends DraftLine = DraftLine> = ReturnType<typeof useImportLines<L>>;

function withResult<L extends DraftLine>(line: L, result: ImportResult | undefined): L {
  if (!result) return line;
  return result.status === "created" ? { ...line, saved: result.customer } : { ...line, refusal: result.message };
}
