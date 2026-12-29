import type { Pilgrim, RoomType, UmrahPackage, UmrahRoom, UmrahStay } from "../api/types";
import { businessToday } from "../format.ts";
import { ROOM_CAPACITY, ageDay, ageOn, takesBed } from "./travellers.ts";

/**
 * Who sleeps where in each hotel (phase 2, piece 7). The API refuses a room
 * with too many people and someone whose sex is not known (backend:
 * umrah-rooms.ts); what is found here is a warning, and staff decide.
 */

export type Sleeper = Pick<Pilgrim, "id" | "bookingId" | "gender" | "dateOfBirth" | "kind" | "roomType" | "mahramId" | "familyId">;

/** The day ages are counted on, and the agency's age under which a child follows a parent anywhere. */
export interface AgeRule {
  trip: Pick<UmrahPackage, "departure" | "returnDate">;
  childAgeLimit: number;
}

/** A man or a woman, no longer a child. Without a birth date, someone registered as a child is one. */
export function isGrown({ dateOfBirth, kind }: Pick<Sleeper, "dateOfBirth" | "kind">, { trip, childAgeLimit }: AgeRule): boolean {
  const age = ageOn(dateOfBirth, ageDay(trip, businessToday()));
  return age === null ? kind === "adult" : age >= childAgeLimit;
}

/** Nobody can say where they sleep until their sex is on file. */
export const lacksSex = (person: Sleeper, rule: AgeRule) => !person.gender && isGrown(person, rule);

/** On the same booking, linked as mahram or in the same family file: they may share a room. */
export const areTogether = (a: Sleeper, b: Sleeper) =>
  a.bookingId === b.bookingId || a.mahramId === b.id || b.mahramId === a.id || (a.familyId !== null && a.familyId === b.familyId);

/** Beds nobody has; those without a bed sleep in their family's. */
export const freeBeds = (roomType: RoomType, people: readonly Pick<Sleeper, "kind">[]) => ROOM_CAPACITY[roomType] - sleepers(people);
export const sleepers = (people: readonly Pick<Sleeper, "kind">[]) => people.filter((p) => takesBed(p.kind)).length;

export interface RoomCheck<P> {
  /** Red: a man and a woman who are not together, the first two found. */
  strangers: [P, P] | null;
  /** Orange: they paid for another type of room. */
  paidAnother: P[];
  /** Orange: it cannot be told whether they may be there. */
  lackSex: P[];
}

export function checkRoom<P extends Sleeper>(roomType: RoomType, people: readonly P[], rule: AgeRule): RoomCheck<P> {
  const grown = people.filter((p) => isGrown(p, rule));
  const women = grown.filter((p) => p.gender === "female");
  let strangers: [P, P] | null = null;
  for (const man of grown.filter((p) => p.gender === "male")) {
    const woman = women.find((p) => !areTogether(man, p));
    if (woman) {
      strangers = [man, woman];
      break;
    }
  }
  return {
    strangers,
    paidAnother: people.filter((p) => takesBed(p.kind) && p.roomType !== roomType),
    lackSex: grown.filter((p) => !p.gender),
  };
}

export const needsCheck = ({ strangers, paidAnother, lackSex }: RoomCheck<unknown>) =>
  strangers !== null || paidAnother.length > 0 || lackSex.length > 0;

/** The rooms that have a bed for each of `movers`, best first: with their own people, then without a warning, then in the hotel's order. */
export function roomsFor<P extends Sleeper>(rooms: ReadonlyArray<{ room: UmrahRoom; people: P[] }>, movers: readonly P[], rule: AgeRule) {
  const ids = new Set(movers.map((p) => p.id));
  const rank = (people: readonly P[], check: RoomCheck<P>) => {
    if (check.strangers) return 3;
    if (people.some((p) => movers.some((mover) => areTogether(mover, p)))) return 0;
    return check.paidAnother.some((p) => ids.has(p.id)) ? 2 : 1;
  };
  return (
    rooms
      // The room they are all in already is not a move.
      .filter(({ people }) => !movers.every((mover) => people.includes(mover)))
      .map(({ room, people }) => {
        const others = people.filter((p) => !ids.has(p.id));
        const check = checkRoom(room.roomType, [...others, ...movers], rule);
        return { room, others, check, free: freeBeds(room.roomType, others), rank: rank(others, check) };
      })
      .filter(({ free }) => free >= sleepers(movers))
      .sort((a, b) => a.rank - b.rank)
  );
}

/** What tells the hotels of a trip apart: the city, with the hotel or its place in the trip when the city comes twice. */
export function stayNames<S extends Pick<UmrahStay, "id" | "hotel">>(stays: readonly S[], cityOf: (stay: S) => string): Map<string, string> {
  const cities = stays.map(cityOf);
  return new Map(
    stays.map((stay, index) => {
      const twice = cities.filter((city) => city === cities[index]).length > 1;
      return [stay.id, twice ? `${cities[index]} (${stay.hotel ?? index + 1})` : cities[index]];
    }),
  );
}
