/**
 * The two machine-readable lines at the bottom of a passport (ICAO 9303,
 * format TD3: 2 x 44 characters), from the text the reader saw to customer
 * fields. Pure functions: no image, no database.
 *
 *   P<DZABENALI<<SAMIR<<<<<<<<<<<<<<<<<<<<<<<<<<
 *   1234567897DZA8503127M3004054<<<<<<<<<<<<<<<6
 *
 * The number and the two dates each carry a check digit, so a misread one is
 * recognised. The names, the sex and the nationality carry none: staff always
 * compare them. The Arabic name, the place of birth and the issue date are
 * not in these lines at all.
 */
import { businessDate } from '../common/dates.js';

/**
 * How far a value can be trusted.
 * - `verified`: its check digit is right.
 * - `compare`: read, but nothing proves it; staff compare it with the passport.
 * - `doubtful`: certainly or probably wrong; staff type it.
 */
export type Trust = 'verified' | 'compare' | 'doubtful';

export interface ReadValue {
  value: string | null;
  trust: Trust;
}

/** Named like the customer's columns, so the form can take them as they are. */
export interface PassportReading {
  lastNameLatin: ReadValue;
  firstNameLatin: ReadValue;
  passport: ReadValue;
  /** Three letters: "DZA". */
  nationality: ReadValue;
  /** "YYYY-MM-DD", like every date of the API. */
  dateOfBirth: ReadValue;
  passportExpiry: ReadValue;
  /** "male", "female", or null when the passport does not say. */
  gender: ReadValue;
}

/** What a photo gives: the passport's data, and how to turn the photo for a person to read it. */
export interface PhotoReading {
  reading: PassportReading;
  /** Degrees clockwise that put the photo upright: 0, 90, 180 or 270. */
  turn: number;
}

export interface MrzLines {
  /** The names. */
  first: string;
  /** The number and the dates. */
  second: string;
  /**
   * The first line was seen with its exact length. If not, a letter may be
   * missing, hidden by a reflection for instance: no check digit would tell.
   */
  whole: boolean;
}

const LINE = 44;
const FILLER = '<';

/** 0-9 count for themselves, A-Z for 10-35, the filler for 0. */
const worth = (char: string) => (char === FILLER ? 0 : /[0-9]/.test(char) ? Number(char) : char.charCodeAt(0) - 55);

/** ICAO 9303 check digit: weights 7, 3, 1, modulo 10. */
export function checkDigit(text: string): string {
  const weights = [7, 3, 1];
  return String([...text].reduce((sum, char, i) => sum + worth(char) * weights[i % 3], 0) % 10);
}

/** Letters the reader may see where only a digit is possible, and the reverse. */
const AS_DIGIT: Record<string, string> = { O: '0', Q: '0', D: '0', I: '1', L: '1', Z: '2', S: '5', G: '6', B: '8', T: '7' };
const AS_LETTER: Record<string, string> = { '0': 'O', '1': 'I', '2': 'Z', '5': 'S', '6': 'G', '8': 'B' };

/** Places of the second line that can only hold digits: the check digits and both dates. */
const DIGITS_ONLY = [[9, 10], [13, 20], [21, 28], [42, 44]] as const;

/**
 * The two lines inside the text the reader returned, brought to 44 characters
 * each, or null. The last pair is taken: the lines are at the bottom.
 */
export function findMrzLines(text: string): MrzLines | null {
  const lines = text
    .toUpperCase()
    .split('\n')
    .map((line) => line.replace(/[^A-Z0-9<]/g, ''))
    .filter((line) => line.length >= 36);

  for (let i = lines.length - 1; i > 0; i--) {
    // A speck before the first letter may be read as a character or two.
    const start = lines[i - 1].search(/P[<A-Z][A-Z<]{3}/);
    if (start < 0 || start > 3 || !/[0-9]{4}/.test(lines[i])) continue;
    const seen = lines[i - 1].slice(start);
    const first = seen.padEnd(LINE, FILLER).slice(0, LINE);
    return {
      first: first.slice(0, 5) + swap(first.slice(5), AS_LETTER),
      second: withDigits(toLineLength(lines[i])),
      whole: seen.length === LINE,
    };
  }
  return null;
}

const swap = (text: string, table: Record<string, string>) => [...text].map((char) => table[char] ?? char).join('');

function withDigits(line: string): string {
  const chars = [...line];
  for (const [from, to] of DIGITS_ONLY) for (let i = from; i < to; i++) chars[i] = AS_DIGIT[chars[i]] ?? chars[i];
  return chars.join('');
}

/**
 * A line of fillers is easily read one short or one long. They all sit after
 * the expiry date (place 28), so the difference is added or removed there and
 * the number and the dates keep their places.
 */
function toLineLength(line: string): string {
  const missing = LINE - line.length;
  const [head, tail] = [line.slice(0, 28), line.slice(28)];
  const fixed = missing >= 0 ? tail.replace(/<+/, (run) => run + FILLER.repeat(missing)) : tail.replace(new RegExp(`<{${-missing}}`), '');
  return (head + fixed).padEnd(LINE, FILLER).slice(0, LINE);
}

/** Which check digits of the second line are right. */
export function checkLine(line: string) {
  const right = (text: string, digit: string) => checkDigit(text) === digit;
  return {
    number: right(line.slice(0, 9), line[9]),
    birth: right(line.slice(13, 19), line[19]),
    expiry: right(line.slice(21, 27), line[27]),
    whole: right(line.slice(0, 10) + line.slice(13, 20) + line.slice(21, 43), line[43]),
  };
}

/** How many of the four check digits are right: 4 is a perfect reading. */
export const scoreLines = ({ second }: MrzLines) => Object.values(checkLine(second)).filter(Boolean).length;

/**
 * Below this many right check digits, the text is not taken for a passport:
 * one digit in ten is right by chance.
 */
export const MIN_SCORE = 2;

/** The customer fields of the two lines, or null when they are not a passport's. */
export function readMrz(lines: MrzLines, today = new Date()): PassportReading | null {
  if (scoreLines(lines) < MIN_SCORE) return null;
  const { first, second, whole } = lines;
  const ok = checkLine(second);
  const [last = '', given = ''] = first.slice(5).split('<<');
  // Names longer than the line are cut on the passport itself: no filler is left at the end.
  const cut = !first.endsWith(FILLER);
  const number = second.slice(0, 9).replaceAll(FILLER, '');
  const nationality = second.slice(10, 13).replaceAll(FILLER, '');

  return {
    lastNameLatin: name(last, whole && (!cut || given !== '')),
    firstNameLatin: name(given, whole && !cut),
    passport: { value: number || null, trust: ok.number && number ? 'verified' : 'doubtful' },
    nationality: { value: nationality || null, trust: /^[A-Z]{1,3}$/.test(nationality) ? 'compare' : 'doubtful' },
    dateOfBirth: date(second.slice(13, 19), ok.birth, birthYear(today)),
    passportExpiry: date(second.slice(21, 27), ok.expiry, (year) => 2000 + year),
    gender: { value: { M: 'male', F: 'female' }[second[20]] ?? null, trust: /[MF]/.test(second[20]) ? 'compare' : 'doubtful' },
  };
}

function name(text: string, complete: boolean): ReadValue {
  const value = text.replaceAll(FILLER, ' ').trim().replace(/ +/g, ' ');
  return { value: value || null, trust: value && complete ? 'compare' : 'doubtful' };
}

/**
 * The line has two digits for the year: the most recent birth date that is not
 * in the future. The day counts, not the year alone: on 25 December 2026,
 * "261228" is someone born in 1926 who will soon be a hundred.
 */
const birthYear = (today: Date) => (year: number, monthAndDay: string) =>
  `${2000 + year}-${monthAndDay}` > businessDate(today) ? 1900 + year : 2000 + year;

function date(text: string, verified: boolean, fullYear: (year: number, monthAndDay: string) => number): ReadValue {
  const monthAndDay = `${text.slice(2, 4)}-${text.slice(4, 6)}`;
  const value = `${fullYear(Number(text.slice(0, 2)), monthAndDay)}-${monthAndDay}`;
  // "850231" has the right shape but is no day.
  const real = /^\d{6}$/.test(text) && new Date(`${value}T00:00:00Z`).toJSON()?.startsWith(value);
  return real ? { value, trust: verified ? 'verified' : 'doubtful' } : { value: null, trust: 'doubtful' };
}
