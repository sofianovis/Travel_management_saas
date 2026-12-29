import type { AgencySettings, FollowUpStep, Pilgrim, RoomType, UmrahBooking, UmrahPackageDetail, UmrahRoom } from "../api/types";
import { ROOM_TYPES } from "../api/values.ts";
import { type DocumentCheck, packageFiles } from "./documents.ts";
import { mahramStatus, needsMahram } from "./mahram.ts";
import { stepOf } from "./steps.ts";

/**
 * The lists of the print centre (phase 2, piece 8, step C): who goes where, in
 * the order each reader needs. Nothing is typed for them: they show what the
 * other tabs hold.
 */

export const LIST_KINDS = ["hotels", "buses", "airport", "incomplete"] as const;
export type ListKind = (typeof LIST_KINDS)[number];

/** What the departure pack can hold, in the order it is printed: the list of travellers, then those above. */
export const PACK_LISTS = ["manifest", ...LIST_KINDS] as const;
export type PackList = (typeof PACK_LISTS)[number];
/** Those given to someone on the way. The incomplete files say who owes money: for the office, on request. */
export const PACK_DEFAULTS: readonly PackList[] = ["manifest", "hotels", "buses", "airport"];

export interface ListOptions {
  /** One hotel only, to send it a list without the others; null: all of them. */
  stayId: string | null;
  /** Passport numbers and nationalities on the hotels' lists. */
  passports: boolean;
}
export const LIST_DEFAULTS: ListOptions = { stayId: null, passports: true };

// --- Hotels -------------------------------------------------------------------

/** A hotel's rooms with the people in them, in the hotel's order, and those who have none there. Empty rooms are left out. */
export function roomingOf({ rooms, pilgrims }: Pick<UmrahPackageDetail, "rooms" | "pilgrims">, stayId: string) {
  const filled = rooms
    .filter((room) => room.stayId === stayId)
    .map((room): { room: UmrahRoom; people: Pilgrim[] } => ({ room, people: pilgrims.filter((p) => room.pilgrimIds.includes(p.id)) }))
    .filter(({ people }) => people.length > 0);
  const placed = new Set(filled.flatMap(({ people }) => people.map((p) => p.id)));
  return { rooms: filled, waiting: pilgrims.filter((p) => !placed.has(p.id)) };
}

/** How many rooms of each type, the largest first; types without a room are left out. */
export const roomCounts = (rooms: ReadonlyArray<{ room: Pick<UmrahRoom, "roomType"> }>): Array<{ roomType: RoomType; count: number }> =>
  ROOM_TYPES.map((roomType) => ({ roomType, count: rooms.filter(({ room }) => room.roomType === roomType).length })).filter(({ count }) => count > 0);

// --- Buses --------------------------------------------------------------------

/**
 * The people of each bus: 2 before 10, those without one last. A bus typed
 * "a" and "A" is the same one.
 */
export function busesOf<P extends Pick<Pilgrim, "busNumber">>(pilgrims: readonly P[]): Array<{ bus: string | null; people: P[] }> {
  const buses = new Map<string, { bus: string | null; people: P[] }>();
  for (const pilgrim of pilgrims) {
    const bus = pilgrim.busNumber?.trim() || null;
    const key = bus?.toLowerCase() ?? "";
    const group = buses.get(key) ?? { bus, people: [] };
    group.people.push(pilgrim);
    buses.set(key, group);
  }
  return [...buses.values()].sort((a, b) =>
    a.bus === null || b.bus === null ? Number(a.bus === null) - Number(b.bus === null) : a.bus.localeCompare(b.bus, "en", { numeric: true }),
  );
}

/** The number to call for a pilgrim: their own, or the payer's (`own` is then false); null when neither is known. */
export function phoneOf(
  { phone, whatsapp, bookingId, customerId }: Pick<Pilgrim, "phone" | "whatsapp" | "bookingId" | "customerId">,
  bookings: ReadonlyArray<Pick<UmrahBooking, "id" | "customerId" | "customer">>,
): { number: string; own: boolean; payer: string } | null {
  const booking = bookings.find(({ id }) => id === bookingId);
  const own = phone || whatsapp;
  const number = own || booking?.customer.phone;
  return number ? { number, own: !!own || booking?.customerId === customerId, payer: booking?.customer.name ?? "" } : null;
}

// --- Bookings -----------------------------------------------------------------

/** The pilgrims with those they were booked with, in the order of the list on screen. */
export function byBooking({ bookings, pilgrims }: Pick<UmrahPackageDetail, "bookings" | "pilgrims">) {
  return [...new Set(pilgrims.map((p) => p.bookingId))].flatMap((id) => {
    const booking = bookings.find((b) => b.id === id);
    return booking ? [{ booking, people: pilgrims.filter((p) => p.bookingId === id) }] : [];
  });
}

// --- Incomplete files ---------------------------------------------------------

export interface FileGaps {
  pilgrim: Pilgrim;
  /** Missing, or there but unsuitable. */
  documents: DocumentCheck[];
  /** Followed by the agency and not done. */
  steps: FollowUpStep[];
  /** The agency wants its staff warned that nobody was chosen. */
  mahram: boolean;
}

/**
 * The bookings with something left to do: a paper, a step or the mahram of one
 * of its pilgrims, or money still to pay. Once the trip is over, only the
 * money counts.
 */
export function incompleteFiles(
  pkg: UmrahPackageDetail,
  settings: Pick<AgencySettings, "pilgrimDocuments" | "followUpSteps" | "mahramRule"> | undefined,
): Array<{ booking: UmrahBooking; people: FileGaps[] }> {
  const files = packageFiles(pkg, settings?.pilgrimDocuments);
  const over = pkg.status === "completed";
  const gapsOf = (pilgrim: Pilgrim): FileGaps => ({
    pilgrim,
    documents: (files.get(pilgrim.id) ?? []).filter(({ state }) => state !== "ready"),
    steps: over ? [] : (settings?.followUpSteps ?? []).filter((step) => stepOf(pilgrim, step).state !== "done"),
    mahram: !over && needsMahram(mahramStatus(pilgrim, pkg, settings?.mahramRule)),
  });
  return pkg.bookings
    .map((booking) => ({
      booking,
      people: pkg.pilgrims
        .filter((p) => p.bookingId === booking.id)
        .map(gapsOf)
        .filter(({ documents, steps, mahram }) => documents.length + steps.length > 0 || mahram),
    }))
    .filter(({ booking, people }) => people.length > 0 || booking.remaining > 0);
}

/**
 * Whether a list has anything to print. Until the agency's settings are
 * known, nobody can say that a file is complete.
 */
export function listState(list: ListKind, pkg: UmrahPackageDetail, settings: Parameters<typeof incompleteFiles>[1]): "ready" | "nothing" | "loading" {
  if (list === "hotels") return pkg.stays.length > 0 ? "ready" : "nothing";
  if (list !== "incomplete") return "ready";
  if (!settings) return "loading";
  return incompleteFiles(pkg, settings).length > 0 ? "ready" : "nothing";
}
