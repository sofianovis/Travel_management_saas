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
/** An Algerian number as it is called from there: "0550 11 22 33" would reach nobody. Any other stays as typed. */
export function fromAbroad(phone: string): string {
  const [, ...groups] = /^213(\d{2,3})(\d\d)(\d\d)(\d\d)$/.exec(internationalPhone(phone)) ?? [];
  return groups.length ? `+213 ${groups.join(" ")}` : phone;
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

/** Long names are written smaller, to stay on two lines: the share of the usual size. */
export const nameScale = (name: string) => (name.length <= 22 ? 1 : name.length <= 32 ? 0.85 : 0.7);
