import { useState } from "react";
import { toast } from "sonner";
import { useTranslations } from "use-intl";
import { api, errorMessage } from "@/lib/api/client";
import { queryKeys, useInvalidate } from "@/lib/api/queries";
import type { ImportResult, ImportSource } from "@/lib/api/types";
import type { ImportField } from "@/lib/import/fields";
import { inRequests, toImportRow } from "@/lib/import/lines";
import type { DraftLine } from "@/lib/import/review";
import { useDraftLines } from "./use-draft-lines";
import { askForList } from "./use-matches";

/** The lines of a list, saved together. Needs the "list.import" right. */
export function useImportLines<L extends DraftLine>(source: ImportSource, required: readonly ImportField[]) {
  const t = useTranslations("imports");
  const invalidate = useInvalidate();
  const drafts = useDraftLines<L>(required, askForList);
  const { reviewed, setLines, askAgain } = drafts;
  const [saving, setSaving] = useState<{ done: number; total: number } | null>(null);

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

  return { ...drafts, saving, save };
}

export type ImportLines<L extends DraftLine = DraftLine> = ReturnType<typeof useImportLines<L>>;

function withResult<L extends DraftLine>(line: L, result: ImportResult | undefined): L {
  if (!result) return line;
  return result.status === "created" ? { ...line, saved: result.customer } : { ...line, refusal: result.message };
}
