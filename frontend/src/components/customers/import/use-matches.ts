import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api/client";
import type { CustomerMatch, ImportMatch } from "@/lib/api/types";
import { inRequests, type identityOf } from "@/lib/import/lines";
import { openQuestions, type DraftLine } from "@/lib/import/review";

const NOTHING = "[]";

type Question = ReturnType<typeof identityOf>;
/** Asks the API what it knows of each person, in the order given. Declared outside components: it must not change. */
export type AskMatches = (people: Question[], signal: AbortSignal) => Promise<ImportMatch[]>;

/** A long list at once. Needs the "list.import" right. */
export const askForList: AskMatches = async (rows, signal) =>
  (await api.post<{ rows: ImportMatch[] }>("/customers/import/check", { rows }, { signal })).rows;

/**
 * A few people, one by one, as the customer form does. Needs no right.
 * Without an Arabic name the Latin one is looked for in both: that is how such
 * a customer is stored (`toImportRow`), and how staff may have typed them.
 */
export const askForEach: AskMatches = (people, signal) =>
  Promise.all(
    people.map(async (person) => {
      const { passport, nin, similar } = await api.get<CustomerMatch>("/customers/match", {
        query: { ...person, name: person.name || person.nameLatin },
        signal,
      });
      const holder = passport ? { field: "passport" as const, ...passport } : nin && { field: "nin" as const, ...nin };
      return { holder, similar: similar[0] ?? null };
    }),
  );

/**
 * Asks the API, for each line, whether the agency already knows the person.
 * It asks once per person, and again when a name or a number is corrected
 * (300 ms after typing stops); a long list goes in several requests.
 */
export function useMatches(lines: readonly DraftLine[], ask: AskMatches) {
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
      ask(
        questions.map((question) => JSON.parse(question) as Question),
        request.signal,
      )
        .then((rows) => setAnswers((known) => new Map([...known, ...questions.map((question, i) => [question, rows[i]] as const)])))
        .catch(() => {
          if (!request.signal.aborted) setFailedOn(next);
        });
    }, 300);
    return () => {
      clearTimeout(timer);
      request.abort();
    };
  }, [next, failed, ask]);

  /** Asks everything again: after customers were added or changed, or a failure. */
  const askAgain = useCallback(() => {
    setAnswers(new Map());
    setFailedOn(NOTHING);
  }, []);

  return { answers, failed, askAgain };
}
