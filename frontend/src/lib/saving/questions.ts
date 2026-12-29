import type { Asker, Conflict } from "./save";

/**
 * The questions a save asks, shown one at a time over everything else by
 * components/shell/SaveQuestions. Kept outside React: the save goes on even if
 * its window is gone, and its question must still be answered.
 */
export type Question =
  | {
      id: number;
      kind: "unsure";
      /** Sent again and still no answer: the window says so. */
      tries: number;
      /** Being sent again. */
      busy: boolean;
      answer: (answer: "again" | "leave") => void;
    }
  | { id: number; kind: "changed"; conflict: Conflict; hasWindow: boolean; answer: (answer: "mine" | "theirs" | "back") => void };

let questions: readonly Question[] = [];
const listeners = new Set<() => void>();
let nextId = 1;

function set(next: readonly Question[]) {
  questions = next;
  listeners.forEach((listener) => listener());
}
const without = (id: number) => questions.filter((question) => question.id !== id);
/** In its own place when it is already shown, else last. */
const put = (question: Question) =>
  set(questions.some(({ id }) => id === question.id) ? questions.map((q) => (q.id === question.id ? question : q)) : [...questions, question]);

export const subscribeQuestions = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const currentQuestion = (): Question | null => questions[0] ?? null;

/** For one save. `hasWindow`: the window it was started from is still there to go back to. */
export function newAsker(hasWindow: () => boolean): Asker {
  const id = nextId++;
  let tries = 0;
  return {
    unsure: () =>
      new Promise((resolve) => {
        tries += 1;
        const question = { id, kind: "unsure" as const, tries };
        put({
          ...question,
          busy: false,
          answer: (answer: "again" | "leave") => {
            // Stays on screen while it is sent again: it closes on an answer, or asks once more.
            if (answer === "again") put({ ...question, busy: true, answer: () => {} });
            resolve(answer);
          },
        });
      }),
    changed: (conflict) =>
      new Promise((resolve) => {
        put({
          id,
          kind: "changed",
          conflict,
          hasWindow: hasWindow(),
          answer: (answer) => {
            set(without(id));
            resolve(answer);
          },
        });
      }),
    settled: () => {
      if (questions.some((question) => question.id === id)) set(without(id));
    },
  };
}
