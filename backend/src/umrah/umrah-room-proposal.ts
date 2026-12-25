import { INFANT_AGE_LIMIT, ROOM_CAPACITY, ageOn, takesBed, type RoomType } from './umrah-rules.js';
import { ageDay, freeBeds, isGrown, type Sleeper, type Trip } from './umrah-rooms.js';

/**
 * Proposes the rooms of a hotel (phase 2, piece 7, step B). Pure functions,
 * tested on their own (umrah-room-proposal.spec.ts). Decided 2026-12-24:
 *
 * 1. everyone gets the type of room they paid for;
 * 2. a family or a booking stays together when it fills a room of that type;
 *    otherwise men go with men and women with women;
 * 3. as few rooms as possible: a group is split only when it saves a room;
 * 4. a child under the agency's age is never separated from the parent: boys
 *    go with the father, girls and babies with the mother.
 *
 * Nobody who has a room is moved. Those who cannot be placed keep waiting:
 * their sex is not on file, no parent of theirs is on the trip, or the
 * parent's room has no bed left for them.
 */

export interface Person extends Sleeper {
  id: string;
  bookingId: string;
  /** What they paid for. */
  roomType: string;
  mahramId: string | null;
  mahramRelation: string | null;
  familyId: string | null;
}
export interface OpenRoom {
  id: string;
  roomType: string;
  pilgrimIds: readonly string[];
}
/** Those who move into a room; `id` is null for a new one. */
export interface ProposedRoom {
  id: string | null;
  roomType: string;
  pilgrimIds: string[];
}

/** A grown person with those who follow them: never separated. */
interface Party {
  lead: Person;
  followers: Person[];
  beds: number;
}
interface Room {
  id: string | null;
  roomType: string;
  free: number;
  /** In it before the proposal. */
  inside: Person[];
  joining: Person[];
}
/** A room of the men's or of the women's while the best filling is looked for; `room` is null for one more. */
interface Slot {
  room: Room | null;
  free: number;
  /** Those of `room`. */
  inside: Person[];
  parties: Party[];
}

/** On the same booking, linked as mahram or in the same family file: they may share a room (frontend: lib/umrah/rooms.ts). */
const areTogether = (a: Person, b: Person) => a.bookingId === b.bookingId || areLinked(a, b) || sameFamily(a, b);
const areLinked = (a: Person, b: Person) => a.mahramId === b.id || b.mahramId === a.id;
const sameFamily = (a: Person, b: Person) => a.familyId !== null && a.familyId === b.familyId;
const areSpouses = (a: Person, b: Person) => areLinked(a, b) && (a.mahramId === b.id ? a : b).mahramRelation === 'husband';

const capacityOf = (roomType: string) => ROOM_CAPACITY[roomType as RoomType];
const bedsOf = (parties: readonly Party[]) => parties.reduce((sum, { beds }) => sum + beds, 0);
const membersOf = (parties: readonly Party[]) => parties.flatMap(({ lead, followers }) => [lead, ...followers]);
/** Someone of these parties is with someone already there. */
const haveFriends = (people: readonly Person[], parties: readonly Party[]) =>
  people.some((p) => parties.some(({ lead }) => areTogether(p, lead)));

/**
 * Who moves into which room. `people`: everyone on the programme, in the order
 * of the bookings; `existing`: the rooms the hotel has, in their order.
 */
export function proposeRooms(people: readonly Person[], existing: readonly OpenRoom[], trip: Trip, childAgeLimit: number): ProposedRoom[] {
  const grown = (p: Person) => isGrown(p, trip, childAgeLimit);
  const byId = new Map(people.map((p) => [p.id, p]));
  const rooms = existing.map(({ id, roomType, pilgrimIds }): Room => {
    const inside = pilgrimIds.flatMap((pilgrimId) => byId.get(pilgrimId) ?? []);
    return { id, roomType, free: freeBeds(roomType, inside), inside, joining: [] };
  });
  const roomOf = new Map(rooms.flatMap((room) => room.inside.map((p): [string, Room] => [p.id, room])));
  const waiting = new Set<Party>();

  const move = (room: Room, parties: readonly Party[]) => {
    room.joining.push(...membersOf(parties));
    room.free -= bedsOf(parties);
    for (const party of parties) waiting.delete(party);
  };
  /** An empty room that staff added, or one more. */
  const emptyRoom = (roomType: string): Room => {
    const added = rooms.find((room) => room.roomType === roomType && room.inside.length + room.joining.length === 0);
    if (added) return added;
    const room = { id: null, roomType, free: capacityOf(roomType), inside: [], joining: [] };
    rooms.push(room);
    return room;
  };
  /** Would some of them be a man and a woman who are not together? */
  const haveStrangers = (group: readonly Person[]) => {
    const [men, women] = ['male', 'female'].map((gender) => group.filter((p) => p.gender === gender && grown(p)));
    return men.some((man) => women.some((woman) => !areTogether(man, woman)));
  };

  // --- Small children, and those without a bed, follow an adult ---
  const adults = people.filter((p) => p.gender && grown(p) && takesBed(p.kind));
  const partyOf = new Map<string, Party>();
  for (const lead of adults) if (!roomOf.has(lead.id)) partyOf.set(lead.id, { lead, followers: [], beds: 1 });
  for (const party of partyOf.values()) waiting.add(party);
  for (const child of people) {
    if (roomOf.has(child.id) || partyOf.has(child.id) || (grown(child) && !child.gender)) continue;
    const beds = takesBed(child.kind) ? 1 : 0;
    for (const adult of grown(child) ? sameSexAdult(child, adults) : parentsOf(child, adults, trip)) {
      const party = partyOf.get(adult.id);
      const room = roomOf.get(adult.id);
      if (party && party.beds + beds <= capacityOf(adult.roomType)) {
        party.followers.push(child);
        party.beds += beds;
      } else if (room && beds <= Math.max(room.free, 0)) {
        room.joining.push(child);
        room.free -= beds;
      } else continue;
      break;
    }
  }

  // --- Those who complete the room of their own people ---
  for (const room of rooms) {
    const group = [...waiting].filter(({ lead }) => lead.roomType === room.roomType && room.inside.some((p) => areTogether(p, lead)));
    if (group.length > 0 && bedsOf(group) === room.free && !haveStrangers([...room.inside, ...room.joining, ...membersOf(group)])) move(room, group);
  }

  // --- A family or a booking that fills a room, the closest links first ---
  for (const link of [sameFamily, areLinked, (a: Person, b: Person) => a.bookingId === b.bookingId, areTogether]) {
    for (const group of groupsOf([...waiting], (a, b) => link(a.lead, b.lead))) {
      for (const sameType of groupsOf(group, (a, b) => a.lead.roomType === b.lead.roomType)) {
        const { roomType } = sameType[0].lead;
        if (sameType.length > 1 && bedsOf(sameType) === capacityOf(roomType) && !haveStrangers(membersOf(sameType))) move(emptyRoom(roomType), sameType);
      }
    }
  }

  // --- The others: men with men, women with women ---
  for (const pool of groupsOf([...waiting], (a, b) => a.lead.roomType === b.lead.roomType && a.lead.gender === b.lead.gender)) {
    const { roomType, gender } = pool[0].lead;
    const open = rooms.filter((room) => {
      const there = [...room.inside, ...room.joining].filter(grown);
      return room.roomType === roomType && room.free > 0 && there.length > 0 && there.every((p) => p.gender === gender);
    });
    for (const { room, parties } of pack(pool, open, capacityOf(roomType))) if (parties.length > 0) move(room ?? emptyRoom(roomType), parties);
  }

  // New rooms follow the bookings: the rooms of one family are near each other.
  const order = new Map(people.map((p, index) => [p.id, index]));
  const first = ({ joining }: Room) => Math.min(...joining.map((p) => order.get(p.id) ?? 0));
  const [old, added] = [rooms.filter((room) => room.id !== null), rooms.filter((room) => room.id === null)];
  return [...old, ...added.sort((a, b) => first(a) - first(b))]
    .filter(({ joining }) => joining.length > 0)
    .map(({ id, roomType, joining }) => ({ id, roomType, pilgrimIds: joining.map((p) => p.id) }));
}

// ---------------------------------------------------------------------------
// Who a child follows

/** Years between a parent and a child: at least, below it they are brothers or sisters, and most often. */
const GENERATION = { min: 16, usual: 30 };
const YEAR = 365.25 * 86_400_000;

/** Adults of the child's own people, the closest link first, then the likeliest age: neither a grown brother nor a grandfather. */
function adultsAround(child: Person, adults: readonly Person[]) {
  const guide = adults.find((p) => p.id === child.mahramId);
  /** 0: chosen as the child's mahram, or married to them; 1: same family file; 2: same booking only. */
  const link = (p: Person) => (p === guide || (guide && areSpouses(p, guide)) ? 0 : sameFamily(p, child) ? 1 : 2);
  const gap = (p: Person) => (p.dateOfBirth && child.dateOfBirth ? (child.dateOfBirth.getTime() - p.dateOfBirth.getTime()) / YEAR : Infinity);
  return adults
    .filter((p) => link(p) === 0 || (areTogether(p, child) && gap(p) >= GENERATION.min))
    .map((person) => ({ person, link: link(person), doubt: Math.abs(gap(person) - GENERATION.usual) }))
    .sort((a, b) => a.link - b.link || (a.doubt === b.doubt ? 0 : a.doubt - b.doubt));
}

/** The parent a child goes with, then the other one if the first has no bed left. */
function parentsOf(child: Person, adults: readonly Person[], trip: Trip): Person[] {
  const around = adultsAround(child, adults);
  const father = around.find(({ person }) => person.gender === 'male');
  const mother = around.find(({ person }) => person.gender === 'female');
  const baby = child.kind === 'infant' || (child.dateOfBirth !== null && ageOn(child.dateOfBirth, ageDay(trip)) < INFANT_AGE_LIMIT);
  // A man who is only on the same booking may not be the father: the mother known to be there comes first.
  const withFather = child.gender === 'male' && !baby && !(father?.link === 2 && mother && mother.link < 2);
  return (withFather ? [father, mother] : [mother, father]).flatMap((found) => found?.person ?? []);
}

/** Someone grown who paid for no bed shares the one of their own people. */
const sameSexAdult = (person: Person, adults: readonly Person[]) =>
  adults.filter((p) => p.gender === person.gender && areTogether(p, person)).slice(0, 1);

// ---------------------------------------------------------------------------
// Filling rooms

/** Splits a list into groups of items linked to each other, directly or through others; in the order of the list. */
function groupsOf<T>(items: readonly T[], areLinkedItems: (a: T, b: T) => boolean): T[][] {
  const left = new Set(items);
  const groups: T[][] = [];
  for (const start of items) {
    if (!left.delete(start)) continue;
    const group = [start];
    for (const member of group) for (const other of left) if (areLinkedItems(member, other)) {
      left.delete(other);
      group.push(other);
    }
    groups.push(group);
  }
  return groups;
}

/** Shares people of one sex and one type of room between the open rooms and as few new ones as possible. */
function pack(pool: readonly Party[], open: readonly Room[], capacity: number): Slot[] {
  const slots = open.map((room): Slot => ({ room, free: room.free, inside: [...room.inside, ...room.joining], parties: [] }));
  const put = (parties: readonly Party[], prefer: (slot: Slot) => boolean) => {
    const beds = bedsOf(parties);
    const fits = slots.filter((slot) => slot.free >= beds);
    const chosen = fits.filter(prefer);
    // The tightest fit leaves the larger holes for larger groups.
    const [best] = (chosen.length > 0 ? chosen : fits).sort((a, b) => a.free - b.free);
    const slot = best ?? { room: null, free: capacity, inside: [], parties: [] };
    if (!best) slots.push(slot);
    slot.parties.push(...parties);
    slot.free -= beds;
  };

  // Each group stays whole; one that is too large for a room is cut into full rooms and a rest.
  const groups = groupsOf(pool, (a, b) => areTogether(a.lead, b.lead)).flatMap((group) => cut(group, capacity));
  for (const group of groups.sort((a, b) => bedsOf(b) - bedsOf(a))) put(group, (slot) => haveFriends(slot.inside, group));

  // Then the emptiest new room is shared out between the others, as long as they have the beds.
  const byFree = () => slots.filter(({ room }) => room === null).sort((a, b) => b.free - a.free);
  while (byFree().some((slot) => shareOut(slot, slots)));
  return slots;
}

/** Empties a new room into the beds left elsewhere, keeping its people together where possible. False when they do not fit. */
function shareOut(emptied: Slot, slots: Slot[]): boolean {
  const others = slots.filter((slot) => slot !== emptied && slot.free > 0);
  const free = new Map(others.map((slot) => [slot, slot.free]));
  const moves: [Slot, Party][] = [];
  for (const party of [...emptied.parties].sort((a, b) => b.beds - a.beds)) {
    const left = (slot: Slot) => free.get(slot) ?? 0;
    const used = (slot: Slot) => moves.some(([to]) => to === slot);
    const [to] = others.filter((slot) => left(slot) >= party.beds).sort((a, b) => Number(used(b)) - Number(used(a)) || left(b) - left(a));
    if (!to) return false;
    moves.push([to, party]);
    free.set(to, left(to) - party.beds);
  }
  for (const [to, party] of moves) {
    to.parties.push(party);
    to.free -= party.beds;
  }
  slots.splice(slots.indexOf(emptied), 1);
  return true;
}

/** Cuts a group into parts that fit a room, the first ones as full as possible. */
function cut(group: readonly Party[], capacity: number): Party[][] {
  const parts: Party[][] = [];
  for (const party of [...group].sort((a, b) => b.beds - a.beds)) {
    const part = parts.find((some) => bedsOf(some) + party.beds <= capacity);
    if (part) part.push(party);
    else parts.push([party]);
  }
  return parts;
}
