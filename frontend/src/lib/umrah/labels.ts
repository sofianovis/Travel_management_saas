import type { UmrahPackageDetail, UmrahStay } from "../api/types";
import { pagesOf } from "./badges.ts";

/**
 * Labels for the luggage and the Zamzam water (phase 2, piece 8, step B).
 * Decided 2026-12-24: three usual sheets, as many labels as staff choose, the
 * guide's and the agency's phones but not the pilgrim's, and a box for the
 * room number, left empty until the hotel gives it.
 */

export const LABEL_KINDS = ["luggage", "zamzam"] as const;
export type LabelKind = (typeof LABEL_KINDS)[number];

/** Sheets of stickers as sold, in millimetres: `columns` x `rows` fill an A4 page. */
export const LABEL_SHEETS = {
  four: { width: 105, height: 148, columns: 2, rows: 2 },
  eight: { width: 105, height: 74, columns: 2, rows: 4 },
  twentyFour: { width: 70, height: 37, columns: 3, rows: 8 },
} as const;
export type LabelSheetSize = keyof typeof LABEL_SHEETS;
export const labelsPerSheet = (sheet: LabelSheetSize) => LABEL_SHEETS[sheet].columns * LABEL_SHEETS[sheet].rows;

/** For one pilgrim. */
export const LABEL_COPIES = [1, 2, 3, 4, 5] as const;

/** How staff want their labels. */
export interface LabelOptions {
  sheet: LabelSheetSize;
  copies: number;
  /** Stickers already gone from the first sheet, whose places stay empty. */
  used: number;
  /** For ordinary paper; on stickers, a line beside the edge would only show how far the printer is off. */
  cutLines: boolean;
}
export const LABEL_DEFAULTS: Record<LabelKind, LabelOptions> = {
  luggage: { sheet: "eight", copies: 2, used: 0, cutLines: false },
  zamzam: { sheet: "twentyFour", copies: 1, used: 0, cutLines: false },
};

/** The pages to print, a person's labels side by side; null is a place left empty. */
export function labelPages<T>(people: readonly T[], { sheet, copies, used }: Omit<LabelOptions, "cutLines">): Array<Array<T | null>> {
  if (people.length === 0) return [];
  const empty: Array<T | null> = Array.from({ length: used }, () => null);
  return pagesOf([...empty, ...people.flatMap((person) => Array.from({ length: copies }, () => person))], labelsPerSheet(sheet));
}

/** How many hotels a label has room for. */
export const LABEL_HOTELS = 3;

/** The person's hotels in the order of the trip, each with the number of their room when the hotel has given it. */
export function labelHotels(
  { stays, rooms }: Pick<UmrahPackageDetail, "stays" | "rooms">,
  pilgrimId: string,
): Array<{ stay: UmrahStay; room: string | null }> {
  return stays
    .filter((stay) => stay.hotel)
    .map((stay) => ({ stay, room: rooms.find((room) => room.stayId === stay.id && room.pilgrimIds.includes(pilgrimId))?.number ?? null }));
}
