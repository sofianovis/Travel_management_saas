import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ActivityService } from '../activity/activity.service.js';
import type { AuthUser } from '../common/auth/auth-user.js';
import { describeChanges, textChange } from '../common/changes.js';
import { dateOnly, dayFirst, dayOf } from '../common/dates.js';
import { later, say } from '../common/i18n/language.js';
import { assertUnchanged, noteEdit } from '../common/saving/record-edits.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { FLIGHT_DIRECTIONS, type ListFlightsQueryDto, type UmrahFlightDto, type UmrahFlightLegDto, type UpdateUmrahFlightDto } from './dto/umrah-flight.dto.js';
import { flightProblem, legsInWords, tripOf, type FlightLeg, type FlightLegs } from './umrah-flights.js';
import { stayProblem } from './umrah-offer.js';
import { isSeason, seasonOf } from './umrah-season.js';
import { FLIGHT_SELECT, flightLegs, flightView, lockFlights, WITH_SEATS, withSeats } from './umrah-seats.js';

/** A flight with the programmes that travel on it. */
const FLIGHT_WITH_PROGRAMMES = {
  ...FLIGHT_SELECT,
  notes: true,
  departure: true,
  returnDate: true,
  season: true,
  packages: {
    select: {
      id: true,
      name: true,
      status: true,
      stays: { select: { arrival: true, nights: true }, orderBy: { position: 'asc' } },
      ...WITH_SEATS,
    },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
  },
} as const satisfies Prisma.UmrahFlightSelect;
type FlightRow = Prisma.UmrahFlightGetPayload<{ select: typeof FLIGHT_WITH_PROGRAMMES }>;

/**
 * `problem`: the hotel that no longer suits the flight's dates. An airline can
 * change them after the hotels were booked, so this is shown, not refused.
 */
const listView = (row: FlightRow) => {
  const { packages, legs: _legs, ...flight } = row;
  return {
    ...flight,
    ...flightView(row), // seats taken, planes there and back
    programmes: packages.map(({ stays, ...pkg }) => ({ ...withSeats(pkg), problem: stayProblem(flight, stays) })),
  };
};

/** The flights Umrah programmes travel on (phase 2, piece 3, step A). */
@Injectable()
export class UmrahFlightsService {
  constructor(
    private prisma: PrismaService,
    private activityService: ActivityService,
  ) {}

  /** In the order they leave. An agency has a few dozen a season: no pages. */
  async findAll(agencyId: string, { season, from }: ListFlightsQueryDto) {
    const flights = await this.prisma.umrahFlight.findMany({
      where: { agencyId, season, departure: from ? { gte: dateOnly(from) } : undefined },
      select: FLIGHT_WITH_PROGRAMMES,
      orderBy: [{ departure: 'asc' }, { id: 'asc' }],
    });
    return flights.map(listView);
  }

  async findOne(id: string, agencyId: string) {
    const flight = await this.prisma.umrahFlight.findFirst({ where: { id, agencyId }, select: FLIGHT_WITH_PROGRAMMES });
    if (!flight) throw missing();
    return listView(flight);
  }

  async create(dto: UmrahFlightDto, agencyId: string) {
    const legs = this.checked({ outbound: dto.outbound.map(legData), return: dto.return.map(legData) });
    const flight = await this.prisma.$transaction((tx) => tx.umrahFlight.create({
      data: { agencyId, ...flightColumns(dto, legs), legs: { create: legRows(legs) } },
      select: FLIGHT_WITH_PROGRAMMES,
    }));
    return listView(flight);
  }

  /** Changes what is sent, and gives its programmes the new dates, times and airports. */
  async update(id: string, dto: UpdateUmrahFlightDto, user: AuthUser) {
    const sent = { ...dto, outbound: dto.outbound?.map(legData), return: dto.return?.map(legData) };
    const { before, after } = await this.prisma.$transaction(async (tx) => {
      const existing = await this.lock(tx, id, user.agencyId);
      const shown = listView(existing);
      await assertUnchanged(tx, user, id, sent, shown);
      const { taken } = shown;
      const stored = flightLegs(existing.legs);
      const legs = this.checked({ outbound: sent.outbound ?? stored.outbound, return: sent.return ?? stored.return });
      const { seats = existing.seats, notes = existing.notes } = dto;
      if (dto.seats != null && dto.seats < taken) throw new BadRequestException(say(
        `عدد المقاعد لا يمكن أن يكون أقل من المحجوزة على هذه الرحلة (${taken})`,
        `Le nombre de places ne peut pas être inférieur aux places prises sur ce vol (${taken})`,
      ));
      await tx.umrahFlight.update({ where: { id }, data: { ...flightColumns({ seats, notes }, legs), legs: { deleteMany: {}, create: legRows(legs) } } });
      // Their season stays: staff may have chosen it.
      await tx.umrahPackage.updateMany({ where: { flightId: id }, data: tripOf(legs) });
      const updated = await tx.umrahFlight.findUniqueOrThrow({ where: { id }, select: FLIGHT_WITH_PROGRAMMES });
      await noteEdit(tx, user, id, sent, shown, listView(updated));
      return { before: existing, after: updated };
    });
    const [old, now] = [flightLegs(before.legs), flightLegs(after.legs)];
    const seats = (value: number | null) => (value === null ? null : String(value));
    const changes = describeChanges(flightName(old), [
      textChange(later('المقاعد', 'places'), seats(before.seats), seats(after.seats)),
      textChange(later('الذهاب', 'aller'), legsInWords(old.outbound), legsInWords(now.outbound)),
      textChange(later('العودة', 'retour'), legsInWords(old.return), legsInWords(now.return)),
    ]);
    if (changes) this.activityService.record(user, 'تعديل رحلة جوية', changes);
    return listView(after);
  }

  /** Only a flight no programme travels on. */
  async remove(id: string, user: AuthUser) {
    const name = await this.prisma.$transaction(async (tx) => {
      const { packages, legs } = await this.lock(tx, id, user.agencyId);
      if (packages.length > 0) throw new ConflictException(say(
        `لا يمكن حذف رحلة تستعملها برامج (${packages.length}): غيّر رحلتها أولاً`,
        `Un vol utilisé par des programmes (${packages.length}) ne peut pas être supprimé : changez d’abord leur vol`,
      ));
      await tx.umrahFlight.delete({ where: { id } });
      return flightName(flightLegs(legs));
    });
    this.activityService.record(user, 'حذف رحلة جوية', name);
    return { success: true };
  }

  // ---------------------------------------------------------------------------

  /** Holds the flight until the transaction ends; 404 for a missing one and for another agency's alike. */
  private async lock(tx: Prisma.TransactionClient, id: string, agencyId: string): Promise<FlightRow> {
    const found = await tx.umrahFlight.findFirst({ where: { id, agencyId }, select: { id: true } });
    if (!found) throw missing();
    await lockFlights(tx, agencyId, [id]);
    return tx.umrahFlight.findUniqueOrThrow({ where: { id }, select: FLIGHT_WITH_PROGRAMMES });
  }

  private checked(legs: FlightLegs<LegData>): FlightLegs<LegData> {
    const problem = flightProblem(legs);
    if (problem) throw new BadRequestException(problem);
    // A date centuries away is a typing error.
    if (!isSeason(seasonOf(dayOf(legs.outbound[0].date)))) throw new BadRequestException(say('تحقق من تاريخ الذهاب', 'Vérifiez la date de départ'));
    return legs;
  }
}

const missing = () => new NotFoundException(say('الرحلة الجوية غير موجودة', 'Vol introuvable'));

/** Names a flight in the activity log. */
const flightName = ({ outbound: [first] }: FlightLegs) =>
  [first.number ?? `${first.origin} - ${first.destination}`, dayFirst(dayOf(first.date))].join(' ');

const legData = (leg: UmrahFlightLegDto) =>
  ({
    airline: leg.airline ?? null,
    number: leg.number?.toUpperCase().replace(/\s+/g, ' ') ?? null,
    origin: leg.origin,
    destination: leg.destination,
    date: dateOnly(leg.date),
    departureTime: leg.departureTime ?? null,
    arrivalTime: leg.arrivalTime ?? null,
    arrivalDays: leg.arrivalDays ?? 0,
  }) satisfies FlightLeg;
type LegData = ReturnType<typeof legData>;

const legRows = (legs: FlightLegs<LegData>) => FLIGHT_DIRECTIONS.flatMap((direction) => legs[direction].map((leg, position) => ({ direction, position, ...leg })));

/** `departure`, `returnDate` and `season` are copied from the planes, to sort and filter. */
function flightColumns({ seats, notes }: Pick<UmrahFlightDto, 'seats' | 'notes'>, legs: FlightLegs<LegData>) {
  const { departure, returnDate } = tripOf(legs);
  return { seats: seats ?? null, notes: notes ?? null, departure, returnDate, season: seasonOf(dayOf(legs.outbound[0].date)) };
}
