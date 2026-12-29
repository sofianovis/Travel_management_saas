import { dayFirst } from "../format.ts";
import { ALGERIAN_CODE, cleanDocument, problemOf, readCell, type Cell } from "./cells.ts";
import type { Mapping, Table } from "./columns.ts";
import { DATE_FIELDS, emptyValues, IMPORT_FIELDS, type CellProblem, type ImportField, type ImportValues } from "./fields.ts";

/** One person of the file. */
export interface ImportLine {
  /** Its line number in the file, as Excel shows it. */
  id: number;
  values: ImportValues;
  /** Values that cannot be saved as they are. */
  problems: Partial<Record<ImportField, CellProblem>>;
  /** Fields that needed attention when the file was read: they stay on screen once corrected. */
  flagged?: ImportField[];
}

const ARABIC = /\p{Script=Arabic}/u;
const LATIN = /\p{Script=Latin}/u;
/** The same name in the two alphabets. */
const TWINS = [
  ["name", "nameLatin"],
  ["firstName", "firstNameLatin"],
  ["lastName", "lastNameLatin"],
  ["fatherName", "fatherNameLatin"],
  ["grandfatherName", "grandfatherNameLatin"],
] as const;

/** A column called "Nom" may hold Arabic names, or both alphabets by turns: each name goes to its own field. */
function sortAlphabets(values: ImportValues) {
  for (const [arabic, latin] of TWINS) {
    const wrongLatin = values[arabic] !== "" && LATIN.test(values[arabic]) && !ARABIC.test(values[arabic]);
    const wrongArabic = values[latin] !== "" && ARABIC.test(values[latin]);
    if (wrongLatin && wrongArabic) [values[arabic], values[latin]] = [values[latin], values[arabic]];
    else if (wrongLatin && values[latin] === "") [values[arabic], values[latin]] = ["", values[arabic]];
    else if (wrongArabic && values[arabic] === "") [values[arabic], values[latin]] = [values[latin], ""];
  }
}

/** The people of the table: every line under the titles that has something in the chosen columns. */
export function readLines(table: Table, titles: number, mapping: Mapping, algerian: string, today?: string): ImportLine[] {
  const lines: ImportLine[] = [];
  table.slice(titles + 1).forEach((row: Cell[], index) => {
    const line: ImportLine = { id: titles + 2 + index, values: emptyValues(), problems: {} };
    let second = "";
    mapping.forEach((field, column) => {
      if (!field) return;
      const read = readCell(field, row[column], today);
      line.values[field] = field === "nationality" && read.value === ALGERIAN_CODE ? algerian : read.value;
      if (read.problem) line.problems[field] = read.problem;
      if (field === "phone") second = read.second ?? "";
    });
    if (line.values.whatsapp === "" && !line.problems.whatsapp) line.values.whatsapp = second;
    if (IMPORT_FIELDS.every((field) => line.values[field] === "" && !line.problems[field])) return;
    sortAlphabets(line.values);
    const flagged = IMPORT_FIELDS.filter((field) => line.problems[field]);
    if (!hasName(line.values)) flagged.unshift("name", "nameLatin");
    lines.push({ ...line, flagged });
  });
  return lines;
}

/** A line after staff typed `value` in one field. */
export function withValue<L extends Pick<ImportLine, "values" | "problems">>(line: L, field: ImportField, value: string): L {
  const problems = { ...line.problems };
  delete problems[field];
  const kind = problemOf(field, value.trim());
  if (kind) problems[field] = { kind, raw: DATE_FIELDS.includes(field) ? dayFirst(value) : value };
  return { ...line, values: { ...line.values, [field]: value }, problems };
}

/** Keeps the value the file gave in spite of the warning (zeros that were not lost). */
export function withoutProblem<L extends Pick<ImportLine, "problems">>(line: L, field: ImportField): L {
  const problems = { ...line.problems };
  delete problems[field];
  return { ...line, problems };
}

/**
 * Leaves empty every value of the line that could not be understood. A number
 * that may have lost its zeros was understood: someone has to look at it.
 */
export function withoutBadValues<L extends Pick<ImportLine, "values" | "problems">>(line: L): L {
  const entries = Object.entries(line.problems) as [ImportField, CellProblem][];
  const cleared = Object.fromEntries(entries.filter(([, { kind }]) => kind !== "zerosLost").map(([field]) => [field, ""]));
  const problems = Object.fromEntries(entries.filter(([, { kind }]) => kind === "zerosLost"));
  return { ...line, values: { ...line.values, ...cleared }, problems };
}

const joined = (...parts: string[]) =>
  parts
    .map((part) => part.trim())
    .filter(Boolean)
    .join(" ");

/** The Arabic and Latin names of a line, whichever columns gave them. */
export const namesOf = (values: ImportValues) => ({
  arabic: values.name.trim() || joined(values.firstName, values.lastName),
  latin: values.nameLatin.trim() || joined(values.firstNameLatin, values.lastNameLatin),
});

/** At least two letters: the shortest name the API accepts. */
export const hasName = (values: ImportValues) => {
  const { arabic, latin } = namesOf(values);
  return (arabic || latin).length >= 2;
};

/** Names or numbers that can be sent: nothing to correct and someone to name. */
export const isComplete = (line: Pick<ImportLine, "values" | "problems">) => hasName(line.values) && Object.keys(line.problems).length === 0;

/**
 * Lines holding the passport or national number of a line above: id of the
 * line -> id of the first one. Only one of them can be saved.
 */
export function repeatedLines(lines: ReadonlyArray<{ id: number; values: ImportValues }>): Map<number, number> {
  const first = new Map<string, number>();
  const repeated = new Map<number, number>();
  for (const { id, values } of lines) {
    for (const field of ["passport", "nin"] as const) {
      const number = cleanDocument(values[field]);
      if (!number) continue;
      const holder = first.get(`${field}:${number}`);
      if (holder === undefined) first.set(`${field}:${number}`, id);
      else if (!repeated.has(id)) repeated.set(id, holder);
    }
  }
  return repeated;
}

/** What identifies a person: sent to POST /customers/import/check. A wrong value is left out. */
export function identityOf({ values, problems }: Pick<ImportLine, "values" | "problems">) {
  const { arabic, latin } = namesOf(values);
  const ok = (field: "passport" | "nin" | "phone" | "dateOfBirth") => (problems[field] ? "" : values[field].trim());
  // One name typed far too long must not make the API refuse the whole question.
  return {
    name: arabic.slice(0, 200),
    nameLatin: latin.slice(0, 200),
    passport: ok("passport"),
    nin: ok("nin"),
    phone: ok("phone"),
    dateOfBirth: ok("dateOfBirth"),
  };
}

/**
 * A line as POST /customers/import expects it. Without an Arabic name, the
 * Latin one takes its place, so the customer can be found and booked at once;
 * staff type the Arabic later.
 */
export function toImportRow(values: ImportValues, extra: { passportFileId?: string } = {}) {
  const { arabic, latin } = namesOf(values);
  const missing = arabic === "";
  return {
    ...values,
    name: arabic || latin,
    nameLatin: latin,
    firstName: missing ? values.firstNameLatin : values.firstName,
    lastName: missing ? values.lastNameLatin : values.lastName,
    ...extra,
  };
}

/** The API reads at most 100 kB in one request, and 100 lines. */
const MAX_ROWS = 100;
const MAX_BYTES = 80_000;

/** Splits rows into requests the API accepts, in the same order. */
export function inRequests<T>(rows: readonly T[]): T[][] {
  const size = new TextEncoder();
  const requests: T[][] = [];
  let bytes = Infinity;
  for (const row of rows) {
    const length = size.encode(JSON.stringify(row)).length + 1;
    if (bytes + length > MAX_BYTES || requests.at(-1)!.length >= MAX_ROWS) {
      requests.push([]);
      bytes = 0;
    }
    requests.at(-1)!.push(row);
    bytes += length;
  }
  return requests;
}
