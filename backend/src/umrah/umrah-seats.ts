import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { say } from '../common/i18n/language.js';
import { freeSeats, type FlightLegs, type FlightSeats } from './umrah-flights.js';

/**
 * Who holds the seats of a programme and of its flight, and the locks that
 * keep two people from selling the last one. Shared by the services of the
 * programmes, the bookings and the flights.
 */

/** The database's side of `takesSeat`: an infant has a line in the manifest, not a seat. */
const INFANTS = { kind: 'infant' } as const satisfies Prisma.PilgrimWhereInput;
export const SEATED = { where: { NOT: INFANTS } } as const;

/** Reads what `withSeats` counts. */
export const WITH_SEATS = {
  _count: { select: { pilgrims: SEATED } },
  pilgrims: { where: INFANTS, select: { id: true } },
} as const satisfies Prisma.UmrahPackageInclude;

/** `booked`: seats taken; `infants`: those who travel without one. */
export const withSeats = <T extends { _count: { pilgrims: number }; pilgrims: unknown[] }>({ _count, pilgrims, ...pkg }: T) => ({
  ...pkg,
  booked: _count.pilgrims,
  infants: pilgrims.length,
});

/** A flight's seats, and those taken by every programme on it. */
export const FLIGHT_SEATS_SELECT = {
  id: true,
  seats: true,
  packages: { select: { _count: { select: { pilgrims: SEATED } } } },
} as const satisfies Prisma.UmrahFlightSelect;

const LEG_ORDER = { position: 'asc' } as const;
/** A flight as a programme shows it: seats and planes. */
export const FLIGHT_SELECT = { ...FLIGHT_SEATS_SELECT, legs: { omit: { flightId: true }, orderBy: LEG_ORDER } } as const satisfies Prisma.UmrahFlightSelect;

type SeatsRow = Prisma.UmrahFlightGetPayload<{ select: typeof FLIGHT_SEATS_SELECT }>;
type FlightRow = Prisma.UmrahFlightGetPayload<{ select: typeof FLIGHT_SELECT }>;
type StoredLeg = Omit<FlightRow['legs'][number], 'direction' | 'position'>;

export const flightSeats = ({ id, seats, packages }: SeatsRow): FlightSeats => ({
  id,
  seats,
  taken: packages.reduce((sum, { _count }) => sum + _count.pilgrims, 0),
});

/** The planes there and the planes back, each in their order. */
export function flightLegs(legs: FlightRow['legs']): FlightLegs<StoredLeg> {
  const towards = (wanted: string) => legs.filter((leg) => leg.direction === wanted).map(({ direction: _direction, position: _position, ...leg }) => leg);
  return { outbound: towards('outbound'), return: towards('return') };
}

export type FlightOnProgramme = FlightSeats & FlightLegs<StoredLeg>;
export const flightView = (row: FlightRow): FlightOnProgramme => ({ ...flightSeats(row), ...flightLegs(row.legs) });

/** A programme with its flight, and `freeSeats`: what it can still sell, with the plane it may share. */
export function withFlight<T extends { capacity: number; booked: number; flight: FlightRow | null }>({ flight: row, ...pkg }: T) {
  const flight = row && flightView(row);
  return { ...pkg, flight, freeSeats: freeSeats({ capacity: pkg.capacity, booked: pkg.booked, flight }) };
}

// ---------------------------------------------------------------------------
// Locks

/**
 * Holds flights until the transaction ends: programmes that share one sell its
 * seats one after the other. Always taken before the programmes' own locks and
 * in the order of their ids, so nobody waits for each other in a circle.
 */
export async function lockFlights(tx: Prisma.TransactionClient, agencyId: string, ids: ReadonlyArray<string | null | undefined>) {
  const wanted = [...new Set(ids.filter((id): id is string => !!id))];
  if (wanted.length === 0) return;
  const locked = await tx.$queryRaw<unknown[]>`
    SELECT "id" FROM "UmrahFlight" WHERE "agencyId" = ${agencyId} AND "id" IN (${Prisma.join(wanted)}) ORDER BY "id" FOR UPDATE`;
  // Same answer for a missing flight and for another agency's.
  if (locked.length !== wanted.length) throw new BadRequestException(say('الرحلة الجوية غير موجودة', 'Vol introuvable'));
}

/** A flight just locked, with its seats and planes. */
export const readFlight = async (tx: Prisma.TransactionClient, id: string) =>
  flightView(await tx.umrahFlight.findUniqueOrThrow({ where: { id }, select: FLIGHT_SELECT }));

/**
 * Locks a programme and its flight for the rest of the transaction, so two
 * bookings cannot both take the last seats or beds, and returns it with its
 * seats. `joins`: a flight it is about to take, locked too. 404 for a missing
 * programme and for another agency's alike.
 */
export async function lockPackage(tx: Prisma.TransactionClient, id: string, agencyId: string, joins?: string | null) {
  const found = await tx.umrahPackage.findFirst({ where: { id, agencyId }, select: { flightId: true } });
  if (!found) throw missing();
  await lockFlights(tx, agencyId, [found.flightId, joins]);
  const [locked] = await tx.$queryRaw<Array<{ flightId: string | null }>>`
    SELECT "flightId" FROM "UmrahPackage" WHERE "id" = ${id} FOR UPDATE`;
  if (!locked) throw missing();
  if (locked.flightId !== found.flightId) throw new ConflictException(say(
    'تغيّرت الرحلة الجوية لهذا البرنامج للتو: أعد المحاولة',
    'Le vol de ce programme vient de changer : réessayez',
  ));
  return withFlight(withSeats(await tx.umrahPackage.findUniqueOrThrow({ where: { id }, include: { ...WITH_SEATS, flight: { select: FLIGHT_SELECT } } })));
}

const missing = () => new NotFoundException(say('البرنامج غير موجود', 'Programme introuvable'));
