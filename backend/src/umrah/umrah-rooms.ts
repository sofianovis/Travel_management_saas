import { today } from '../common/dates.js';
import { ROOM_CAPACITY, ageOn, takesBed, type RoomType } from './umrah-rules.js';

/**
 * Who sleeps where in each hotel (phase 2, piece 7). Pure functions, tested on
 * their own (umrah-rooms.spec.ts).
 *
 * The API refuses more people than beds, and someone whose sex is not known.
 * A room mixing a man and a woman who are not together, or someone who paid for
 * another type, is a warning on the page (decided 2026-12-24; frontend:
 * lib/umrah/rooms.ts).
 */

/** What decides where someone can sleep. */
export interface Sleeper {
  kind: string;
  gender: string | null;
  dateOfBirth: Date | null;
}
export interface Trip {
  departure: Date | null;
  returnDate: Date | null;
}

/** The day ages are counted on: the return, as for prices, or the best date known. */
export const ageDay = ({ departure, returnDate }: Trip): Date => returnDate ?? departure ?? today();

/**
 * A man or a woman, no longer a child who follows a parent anywhere: from the
 * agency's child age on. Without a birth date, someone registered as a child
 * is one.
 */
export function isGrown({ kind, dateOfBirth }: Pick<Sleeper, 'kind' | 'dateOfBirth'>, trip: Trip, childAgeLimit: number): boolean {
  if (!dateOfBirth) return kind === 'adult';
  return ageOn(dateOfBirth, ageDay(trip)) >= childAgeLimit;
}

/** Beds left in a room; below zero, too many people. Those without a bed sleep in their family's. */
export const freeBeds = (roomType: string, people: ReadonlyArray<Pick<Sleeper, 'kind'>>): number =>
  ROOM_CAPACITY[roomType as RoomType] - people.filter(({ kind }) => takesBed(kind)).length;

/** The place of a new room in the hotel's list: the first one left empty, from 1. It names the room until the hotel gives its number. */
export function nextPosition(taken: readonly number[]): number {
  const used = new Set(taken);
  let position = 1;
  while (used.has(position)) position++;
  return position;
}
