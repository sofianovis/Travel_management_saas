import { BLOOD_TYPES } from "../api/values.ts";
import { businessToday, dayFirst } from "../format.ts";
import { PHONE_PATTERN } from "../forms/rules.ts";
import { DATE_FIELDS, MAX_LENGTHS, PHONE_FIELDS, type CellProblem, type ImportField, type ProblemKind } from "./fields.ts";

/** What a spreadsheet cell holds. Dates come from cells formatted as dates, at 00:00 UTC. */
export type Cell = string | number | boolean | Date | null | undefined;

/** A cell once read. `second`: a second phone number found in the same cell. */
export type ReadCell = { value: string; problem?: CellProblem; second?: string };

/** The nationality as the passport writes it; the screens turn it into a word. */
export const ALGERIAN_CODE = "DZA";

/** Arabic-Indic digits become 0-9, and every kind of space a plain one. */
export const plainText = (text: string) =>
  text
    .normalize("NFKC")
    .replace(/[\u0660-\u0669]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[\u06f0-\u06f9]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, "") // invisible direction marks
    .replace(/\s+/g, " ")
    .trim();

/** Lower case, without accents or Arabic spelling variants: to compare words typed by different people. */
export const wordKey = (text: string) =>
  plainText(text)
    .normalize("NFKD")
    .replace(/[\p{M}\u0640]/gu, "")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}+]+/gu, " ")
    .trim();

// ---- Dates -----------------------------------------------------------------

const pad = (value: number) => String(value).padStart(2, "0");

/** "YYYY-MM-DD", or null for a day that does not exist. */
function isoDay(year: number, month: number, day: number): string | null {
  const date = new Date(Date.UTC(year, month - 1, day));
  const exists = date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  return exists ? `${year}-${pad(month)}-${pad(day)}` : null;
}

/** French, Algerian Arabic and Middle-Eastern month names, as wordKey writes them. */
const MONTHS = [
  "janvier janv jan جانفي يناير january",
  "fevrier fevr fev feb فيفري فبراير february",
  "mars mar مارس march",
  "avril avr apr افريل ابريل april",
  "mai may ماي مايو",
  "juin jun جوان يونيو june",
  "juillet juil jul جويليه يوليو july",
  "aout aug اوت اغسطس august",
  "septembre sept sep سبتمبر september",
  "octobre oct اكتوبر october",
  "novembre nov نوفمبر november",
  "decembre dec ديسمبر december",
].map((names) => names.split(" "));

/** Two digits: a birth date is not in the future (the day counts, not the year alone), a passport is of this century. */
const fullYear = (field: ImportField, year: number, monthAndDay: string, today: string) =>
  field === "dateOfBirth" && `${2000 + year}-${monthAndDay}` > today ? 1900 + year : 2000 + year;

/**
 * A date written the Algerian way: day, month, year. "01/21/1980" (month first)
 * is refused rather than turned around: in such a file "03/05/1980" would be
 * read wrong without anyone seeing it.
 */
function readDateText(field: ImportField, raw: string, today: string): { value: string } | { kind: ProblemKind } {
  const text = plainText(raw).replace(/[ T]\d{1,2}:\d{2}(:\d{2})?.*$/, "");
  if (/^\d{4}$/.test(text)) return { kind: "yearOnly" };
  let day: number, month: number, year: number;
  let match: RegExpExecArray | null;
  if ((match = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(text))) {
    [year, month, day] = match.slice(1).map(Number);
  } else if ((match = /^(\d{1,2})[-/. ]+(\d{1,2})[-/. ]+(\d{4}|\d{2})$/.exec(text))) {
    [day, month] = [Number(match[1]), Number(match[2])];
    year = match[3].length === 2 ? fullYear(field, Number(match[3]), `${pad(month)}-${pad(day)}`, today) : Number(match[3]);
  } else if ((match = /^(\d{1,2})(?:er)?[ -]+([^\d ]+)[ -]+(\d{4})$/u.exec(text))) {
    const name = wordKey(match[2]);
    [day, month, year] = [Number(match[1]), MONTHS.findIndex((names) => names.includes(name)) + 1, Number(match[3])];
  } else {
    return { kind: "date" };
  }
  const value = month > 0 ? isoDay(year, month, day) : null;
  return value ? { value } : { kind: "date" };
}

/** Excel stores a date as a number of days since 1899-12-30: seen when the cell lost its date format. */
const fromSerial = (serial: number) => new Date(Date.UTC(1899, 11, 30) + Math.floor(serial) * 86_400_000).toISOString().slice(0, 10);

function outOfRange(field: ImportField, value: string, today: string): boolean {
  if (value < "1900-01-01" || value > "2099-12-31") return true;
  // Excel also turns a birth typed "21/01/28" into 2028.
  if (field === "passportExpiry") return value < "2000-01-01";
  return value > today;
}

function readDate(field: ImportField, cell: Cell, today: string): ReadCell {
  const raw = cell instanceof Date ? (Number.isNaN(cell.getTime()) ? "" : cell.toISOString().slice(0, 10)) : plainText(String(cell ?? ""));
  if (raw === "") return { value: "" };
  const read =
    cell instanceof Date ? { value: raw } : typeof cell === "number" && cell >= 3000 ? { value: fromSerial(cell) } : readDateText(field, raw, today);
  if ("kind" in read) return { value: "", problem: { kind: read.kind, raw } };
  if (outOfRange(field, read.value, today)) return { value: "", problem: { kind: "dateRange", raw: dayFirst(read.value) } };
  return { value: read.value };
}

// ---- Numbers ---------------------------------------------------------------

/** Passport and national numbers in the form the API stores (normalizeDocumentNumber). */
export const cleanDocument = (text: string) =>
  plainText(text)
    .replace(/[\s\u2010-\u2015./_-]/g, "")
    .toUpperCase();

/** Algerian passport numbers have nine digits. */
const PASSPORT_DIGITS = 9;

function readDocument(field: "passport" | "nin", cell: Cell): ReadCell {
  if (typeof cell === "number") {
    // Above 15 digits Excel has already replaced the last ones: the number is lost, whatever it shows.
    if (!Number.isInteger(cell) || cell >= 1e15)
      return { value: "", problem: { kind: "digitsLost", raw: cell.toLocaleString("en", { useGrouping: false }) } };
    const digits = String(cell);
    if (field === "passport" && digits.length < PASSPORT_DIGITS) return { value: digits, problem: { kind: "zerosLost", raw: digits } };
    return { value: digits };
  }
  const raw = plainText(String(cell ?? ""));
  // "1,09989E+17": the same loss, saved as text.
  if (/^\d([.,]\d+)?E\+?\d+$/i.test(raw) && field === "nin") return { value: "", problem: { kind: "digitsLost", raw } };
  return withProblem(field, cleanDocument(raw), raw);
}

/** 550112233 is a mobile whose first zero Excel dropped; 213550112233 lacks its "+". */
function phoneOf(text: string): string {
  const digits = text.replace(/\D/g, "");
  if (digits === text && (/^[5-7]\d{8}$/.test(digits) || /^[2-4]\d{7}$/.test(digits))) return `0${digits}`;
  if (digits === text && /^213\d{8,9}$/.test(digits)) return `+${digits}`;
  return text;
}

type PhoneField = (typeof PHONE_FIELDS)[number];
const isPhone = (field: ImportField): field is PhoneField => (PHONE_FIELDS as readonly ImportField[]).includes(field);

function readPhone(field: PhoneField, cell: Cell): ReadCell {
  const raw = plainText(String(cell ?? ""));
  // Two numbers in one cell: "0550 11 22 33 / 0661 00 00 00".
  const [first = "", second = ""] = raw
    .split(/[/;,|\n]| ou | et | او /i)
    .map((part) => part.trim())
    .filter(Boolean);
  const read = withProblem(field, phoneOf(first), raw);
  const other = phoneOf(second);
  return PHONE_PATTERN.test(other) ? { ...read, second: other } : read;
}

// ---- Lists -----------------------------------------------------------------

const GENDER_WORDS: Record<string, "male" | "female"> = {
  ...Object.fromEntries(["m", "h", "homme", "male", "masculin", "mr", "ذكر", "رجل"].map((word) => [word, "male"])),
  ...Object.fromEntries(["f", "femme", "female", "feminin", "mme", "mlle", "انثي", "امراه"].map((word) => [word, "female"])),
};

const ALGERIAN_WORDS = [
  "dza",
  "dz",
  "alg",
  "algerien",
  "algerienne",
  "algerie",
  "algeria",
  "algerian",
  "جزائري",
  "جزائريه",
  "الجزائر",
  "الجزائريه",
].map(wordKey);

// ---- One cell --------------------------------------------------------------

/** What is wrong with a value typed or corrected by staff; undefined when it can be saved. */
export function problemOf(field: ImportField, value: string, today = businessToday()): ProblemKind | undefined {
  if (value === "") return undefined;
  if (DATE_FIELDS.includes(field)) return outOfRange(field, value, today) ? "dateRange" : undefined;
  if (isPhone(field)) return PHONE_PATTERN.test(value) ? undefined : "phone";
  if (field === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value)) return "email";
  // "En cours" in the passport column is not a number: at least one digit.
  if ((field === "passport" || field === "nin") && !/^(?=.*\d)[A-Z0-9]+$/.test(cleanDocument(value))) return "document";
  if (value.length > (MAX_LENGTHS[field] ?? Infinity)) return "tooLong";
  return undefined;
}

const withProblem = (field: ImportField, value: string, raw: string): ReadCell => {
  const kind = problemOf(field, value);
  return kind ? { value, problem: { kind, raw } } : { value };
};

/** A cell of the file as a value of the field. */
export function readCell(field: ImportField, cell: Cell, today = businessToday()): ReadCell {
  if (DATE_FIELDS.includes(field)) return readDate(field, cell, today);
  if (field === "passport" || field === "nin") return readDocument(field, cell);
  if (isPhone(field)) return readPhone(field, cell);

  const raw = cell instanceof Date ? dayFirst(cell.toISOString().slice(0, 10)) : plainText(String(cell ?? ""));
  if (raw === "") return { value: "" };
  if (field === "gender") {
    const value = GENDER_WORDS[wordKey(raw)];
    return value ? { value } : { value: "", problem: { kind: "gender", raw } };
  }
  if (field === "bloodType") {
    const value = raw
      .toUpperCase()
      .replace(/\s/g, "")
      .replace(/0/, "O")
      .replace(/[\u2010-\u2015\u2212]/, "-");
    return (BLOOD_TYPES as readonly string[]).includes(value) ? { value } : { value: "", problem: { kind: "bloodType", raw } };
  }
  if (field === "nationality" && ALGERIAN_WORDS.includes(wordKey(raw))) return { value: ALGERIAN_CODE };
  return withProblem(field, raw, raw);
}
