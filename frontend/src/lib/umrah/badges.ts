import type { Pilgrim, UmrahPackage, UmrahStay } from "../api/types";
import { internationalPhone } from "../format.ts";

/**
 * The pilgrims' badges (phase 2, piece 8, step A). Decided 2026-12-24: two
 * sizes, photos as staff choose, the guide's two numbers then the agency's,
 * and no passport number: anyone who finds a badge could read it.
 */

/** In millimetres. An A4 page holds `columns` x `rows` of them, cut along the lines. */
export const BADGE_SIZES = {
  /** Worn around the neck: a quarter of a page. */
  large: { width: 105, height: 148, columns: 2, rows: 2 },
  /** A bank card. */
  small: { width: 85.6, height: 54, columns: 2, rows: 5 },
} as const;
export type BadgeSize = keyof typeof BADGE_SIZES;
export const badgesPerPage = (size: BadgeSize) => BADGE_SIZES[size].columns * BADGE_SIZES[size].rows;

/** Some agencies print no photos of women. */
export const PHOTO_CHOICES = ["everyone", "men", "nobody"] as const;
export type PhotoChoice = (typeof PHOTO_CHOICES)[number];

/** Whether a badge has a place for the photo; without the sex on file, "men only" prints none. */
export const showsPhoto = ({ gender }: Pick<Pilgrim, "gender">, choice: PhotoChoice) =>
  choice === "everyone" || (choice === "men" && gender === "male");

/** How many hotels a badge has room for. */
export const BADGE_HOTELS = 3;

/** The hotels to write on a badge, each once: a group may come back to the same one. */
export function badgeHotels(stays: readonly UmrahStay[]): UmrahStay[] {
  const key = ({ city, otherCity, hotel }: UmrahStay) => [city, otherCity, hotel].join("|");
  return stays.filter((stay, i) => stay.hotel && stays.findIndex((other) => key(other) === key(stay)) === i);
}

export interface PhoneLine {
  /** To read. */
  number: string;
  /** What a phone calls from any country. */
  dial: string;
}
const SAUDI = "966";
/** An Algerian or Saudi number as it is called from abroad: "0550 11 22 33" would reach nobody there. Any other stays as typed. */
export function fromAbroad(phone: string): string {
  const digits = internationalPhone(phone);
  const [, ...groups] = /^(213)(\d{2,3})(\d\d)(\d\d)(\d\d)$/.exec(digits) ?? /^(966)(\d\d)(\d{3})(\d{4})$/.exec(digits) ?? [];
  return groups.length ? `+${groups.join(" ")}` : phone;
}

/** The guide's numbers, the one used there first: the QR code calls it. */
export function guidePhones({ guidePhone, guidePhoneSaudi }: Pick<UmrahPackage, "guidePhone" | "guidePhoneSaudi">): PhoneLine[] {
  const lines: PhoneLine[] = [];
  if (guidePhoneSaudi) lines.push({ number: guidePhoneSaudi, dial: `+${internationalPhone(guidePhoneSaudi, SAUDI)}` });
  if (guidePhone) lines.push({ number: fromAbroad(guidePhone), dial: `+${internationalPhone(guidePhone)}` });
  return lines;
}

/** A list cut into pages. */
export const pagesOf = <T>(items: readonly T[], perPage: number): T[][] =>
  Array.from({ length: Math.ceil(items.length / perPage) }, (_, page) => items.slice(page * perPage, (page + 1) * perPage));

/** The width of a wide letter, in millimetres for each point of its size: measured on "شمس الضحى" and "MOHAMMED WAHIB". */
const LETTER = { arabic: 0.21, latin: 0.24 };

/**
 * How large a name is written, in points: as large as `max` when even its widest
 * letters fit in `width` millimetres, then smaller, down to `min`, from where it takes a second line.
 */
export function nameSize(name: string, { max, min }: { max: number; min: number }, width: number): number {
  const letter = /[\u0600-\u06FF]/.test(name) ? LETTER.arabic : LETTER.latin;
  return Math.max(min, Math.min(max, Math.round((width / (Math.max(1, name.length) * letter)) * 10) / 10));
}
