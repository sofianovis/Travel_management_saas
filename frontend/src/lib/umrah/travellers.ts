import type { PilgrimKind, RoomType, UmrahPackage } from "../api/types";

/**
 * Who takes a seat and a bed on an Umrah package, at what price and cost
 * (phase 2, piece 2). The API applies the same rules and has the last word
 * (backend: umrah-rules.ts); here they fill the forms and the totals.
 */

export interface Traveller {
  kind: PilgrimKind;
  roomType: RoomType;
}

/** Beds per room type. */
export const ROOM_CAPACITY: Record<RoomType, number> = { quint: 5, quad: 4, triple: 3, double: 2, single: 1 };

/** An infant travels on a parent's knees. */
export const takesSeat = (kind: PilgrimKind) => kind !== "infant";
/** A child without a bed and an infant sleep in their family's room. */
export const takesBed = (kind: PilgrimKind) => kind === "adult" || kind === "child_bed";

// --- Ages -------------------------------------------------------------------

/** Under this age on the flight a baby needs no seat. */
export const INFANT_AGE_LIMIT = 2;
/** Used until the agency's own limit is known (AgencySettings.childAgeLimit). */
export const DEFAULT_CHILD_AGE_LIMIT = 12;

/** Full years on a day, both "YYYY-MM-DD"; null without a birth date. */
export function ageOn(dateOfBirth: string | null, day: string): number | null {
  if (!dateOfBirth) return null;
  const years = Number(day.slice(0, 4)) - Number(dateOfBirth.slice(0, 4));
  // "MM-DD" compares as text: the birthday has passed, or not yet.
  return day.slice(5) >= dateOfBirth.slice(5) ? years : years - 1;
}

/** The day ages are counted on: the return, or the best date known. */
export const ageDay = (pkg: Pick<UmrahPackage, "departure" | "returnDate">, today: string) => pkg.returnDate ?? pkg.departure ?? today;

/**
 * The kind proposed for someone of this age; staff can choose another one.
 * A child gets the bed when the package has that price. Without a birth date,
 * an adult.
 */
export function proposedKind(age: number | null, childAgeLimit: number, pkg: PackagePrices): PilgrimKind {
  if (age === null || age >= childAgeLimit) return "adult";
  if (age < INFANT_AGE_LIMIT) return "infant";
  return !pkg.priceChildBed && pkg.priceChildNoBed ? "child_no_bed" : "child_bed";
}

// --- Prices and costs ---------------------------------------------------------

/** The package's fields, by room type and by kind. The forms and the lists are built from these. */
export const ROOM_PRICE = {
  quint: "priceQuint",
  quad: "priceQuad",
  triple: "priceTriple",
  double: "priceDouble",
  single: "priceSingle",
} as const satisfies Record<RoomType, keyof UmrahPackage>;

export const KIND_PRICE = {
  child_bed: "priceChildBed",
  child_no_bed: "priceChildNoBed",
  infant: "priceInfant",
} as const satisfies Record<Exclude<PilgrimKind, "adult">, keyof UmrahPackage>;

export const HOTEL_COST = {
  quint: "costHotelQuint",
  quad: "costHotelQuad",
  triple: "costHotelTriple",
  double: "costHotelDouble",
  single: "costHotelSingle",
} as const satisfies Record<RoomType, keyof UmrahPackage>;

export type PackagePrices = Pick<UmrahPackage, (typeof ROOM_PRICE)[RoomType] | (typeof KIND_PRICE)[keyof typeof KIND_PRICE]>;
export type PackageCosts = Pick<UmrahPackage, "costFlight" | "costFlightInfant" | "costVisa" | (typeof HOTEL_COST)[RoomType]>;

/**
 * The package's price for a traveller: by room type for an adult, the same in
 * every room for the others. Null when it is not sold (0 counts as none).
 */
export const packagePrice = (pkg: PackagePrices, { kind, roomType }: Traveller): number | null =>
  pkg[kind === "adult" ? ROOM_PRICE[roomType] : KIND_PRICE[kind]] || null;

/** What a traveller costs the agency; costs not entered, or not shown to this user, count as 0. */
export function pilgrimCost(pkg: PackageCosts, { kind, roomType }: Traveller): number {
  const flight = takesSeat(kind) ? pkg.costFlight : pkg.costFlightInfant;
  const hotel = takesBed(kind) ? pkg[HOTEL_COST[roomType]] : 0;
  return (flight ?? 0) + (pkg.costVisa ?? 0) + (hotel ?? 0);
}

/**
 * True when a traveller's cost is incomplete, which makes the profit look
 * higher than it is: neither flight nor hotel (a visa alone is not a trip), or no hotel cost for their room type
 * while the package has one for others. Not asked for an infant, who often
 * costs nothing. The same rule as the API's profit report (backend: umrah/umrah-rules.ts).
 */
export function isCostMissing(pkg: PackageCosts, traveller: Traveller): boolean {
  const { kind, roomType } = traveller;
  if (!takesSeat(kind)) return false;
  if (!takesBed(kind)) return !pkg.costFlight;
  if (pkg[HOTEL_COST[roomType]]) return false;
  return !pkg.costFlight || Object.values(HOTEL_COST).some((field) => pkg[field]);
}
