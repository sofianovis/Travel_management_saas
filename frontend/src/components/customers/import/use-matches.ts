import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api/client";
import type { ImportMatch } from "@/lib/api/types";
import { inRequests } from "@/lib/import/lines";
import { openQuestions, type DraftLine } from "@/lib/import/review";

const NOTHING = "[]";

/**
 * Asks the API, for each line, whether the agency already knows the person.
 * It asks once per person, and again when a name or a number is corrected
 * (300 ms after typing stops); a long list goes in several requests.
 */
export function useMatches(lines: readonly DraftLine[]) {
  const [answers, setAnswers] = useState<ReadonlyMap<string, ImportMatch>>(new Map());
  const [failedOn, setFailedOn] = useState(NOTHING);
  // The next request as text: it stays the same until its own lines change.
  const next = useMemo(() => JSON.stringify(inRequests(openQuestions(lines, answers))[0] ?? []), [lines, answers]);
  const failed = next !== NOTHING && next === failedOn;

  useEffect(() => {
    if (next === NOTHING || failed) return;
    const questions = JSON.parse(next) as string[];
    const request = new AbortController();
    const timer = setTimeout(() => {
      api
        .post<{ rows: ImportMatch[] }>(
          "/customers/import/check",
          { rows: questions.map((question) => JSON.parse(question)) },
          { signal: request.signal },
        )
        .then(({ rows }) => setAnswers((known) => new Map([...known, ...questions.map((question, i) => [question, rows[i]] as const)])))
        .catch(() => {
          if (!request.signal.aborted) setFailedOn(next);
        });
    }, 300);
    return () => {
      clearTimeout(timer);
      request.abort();
    };
  }, [next, failed]);

  /** Asks everything again: after customers were added or changed, or a failure. */
  const askAgain = useCallback(() => {
    setAnswers(new Map());
    setFailedOn(NOTHING);
  }, []);

  return { answers, failed, askAgain };
}
