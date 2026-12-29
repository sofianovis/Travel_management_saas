import type { ImportMatch } from "../api/types";
import type { ImportField } from "./fields.ts";
import { hasName, identityOf, repeatedLines, withValue, type ImportLine } from "./lines.ts";

/** A line on screen, with what staff decided about it. */
export interface DraftLine extends ImportLine {
  /** A photo still being sent or read, or that could not be sent. */
  pending?: "reading" | "failed";
  /** Left out by staff. */
  skipped?: boolean;
  /** The customer it looks like: staff said it is someone else. */
  notSame?: string;
  /** The customer it looks like: staff said it is them. Their file is used. */
  same?: { id: string; name: string };
  /** Lines read from a photo: staff compared the values with it. Undefined when there is no photo. */
  compared?: boolean;
  /** Why the API refused it. */
  refusal?: string;
  /** The customer it became. */
  saved?: { id: string; name: string };
  /** Its passport photo. */
  fileId?: string;
}

export type LineStatus =
  | "reading"
  | "failed"
  | "saved"
  | "skipped"
  /** Already a customer: the same passport or national number, or staff said so. */
  | "known"
  /** The same number as a line above. */
  | "repeated"
  /** A value to correct, or no name. */
  | "fix"
  /** Looks like a customer of the agency: staff decide. */
  | "similar"
  | "compare"
  /** The API has not said yet whether the agency knows the person. */
  | "checking"
  | "ready";

export interface ReviewedLine<L extends DraftLine = DraftLine> {
  line: L;
  status: LineStatus;
  match?: ImportMatch;
  /** The line above that has the same number. */
  repeatedOf?: number;
}

/** What the API was asked about a line: a new question as soon as a name or a number changes. */
export const questionOf = (line: DraftLine) => JSON.stringify(identityOf(line));

/** The line after staff typed a value: what the photo shows has to be compared again (it shows no phone number). */
export function edited<L extends DraftLine>(line: L, field: ImportField, value: string): L {
  const compared = line.compared === undefined || field === "phone" ? line.compared : false;
  return { ...withValue(line, field, value), compared, refusal: undefined, same: undefined };
}

const isOpen = (line: DraftLine) => !line.pending && !line.saved && !line.skipped;

/** The questions not answered yet, each one once. */
export function openQuestions(lines: readonly DraftLine[], answers: ReadonlyMap<string, ImportMatch>): string[] {
  const questions = lines.filter((line) => isOpen(line) && hasName(line.values)).map(questionOf);
  return [...new Set(questions)].filter((question) => !answers.has(question));
}

function statusOf(line: DraftLine, match: ImportMatch | undefined, repeated: boolean, required: readonly ImportField[]): LineStatus {
  if (line.pending) return line.pending;
  if (line.saved) return "saved";
  if (line.skipped) return "skipped";
  if (match?.holder || line.same) return "known";
  if (repeated) return "repeated";
  const missing = !hasName(line.values) || required.some((field) => line.values[field].trim() === "");
  if (missing || line.refusal || Object.keys(line.problems).length > 0) return "fix";
  if (match?.similar && match.similar.id !== line.notSame) return "similar";
  if (line.compared === false) return "compare";
  return match ? "ready" : "checking";
}

/** Where each line stands. Only "ready" lines are ever sent to be saved. */
export function review<L extends DraftLine>(
  lines: readonly L[],
  answers: ReadonlyMap<string, ImportMatch>,
  required: readonly ImportField[] = [],
): ReviewedLine<L>[] {
  const repeated = repeatedLines(lines.filter((line) => !line.skipped && !line.pending));
  return lines.map((line) => {
    const match = answers.get(questionOf(line));
    const repeatedOf = repeated.get(line.id);
    return { line, match, repeatedOf, status: statusOf(line, match, repeatedOf !== undefined, required) };
  });
}

/** The filters above a list: what is left to do, what will be saved, what will not. */
export const LINE_GROUPS = {
  todo: ["fix", "similar", "compare", "failed"],
  ready: ["ready", "checking"],
  out: ["known", "repeated", "skipped"],
  saved: ["saved"],
} as const satisfies Record<string, readonly LineStatus[]>;
export type LineGroup = keyof typeof LINE_GROUPS;

export const inGroup = (group: LineGroup, status: LineStatus) => (LINE_GROUPS[group] as readonly LineStatus[]).includes(status);

/** The next line that waits for someone, after this one, then from the top; null when none is left. */
export function nextToDo(lines: readonly ReviewedLine[], after: number): number | null {
  const waiting = lines.filter(({ line, status }) => line.id !== after && inGroup("todo", status));
  return (waiting.find(({ line }) => line.id > after) ?? waiting[0])?.line.id ?? null;
}
