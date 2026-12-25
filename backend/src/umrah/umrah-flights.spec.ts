import { dateOnly } from '../common/dates.js';
import { inLanguage } from '../common/i18n/language.js';
import { flightProblem, freeOnFlight, freeSeats, legsInWords, totalFreeSeats, tripOf, type FlightLeg } from './umrah-flights.js';

const leg = (origin: string, destination: string, date: string, over: Partial<FlightLeg> = {}): FlightLeg => ({ origin, destination, date: dateOnly(date), ...over });

/** Algiers - Istanbul - Jeddah by night, and back direct. */
const viaIstanbul = {
  outbound: [
    leg('ALG', 'IST', '2027-02-20', { airline: 'Turkish Airlines', number: 'TK 654', departureTime: '15:00', arrivalTime: '20:30' }),
    leg('IST', 'JED', '2027-02-20', { number: 'TK 96', departureTime: '23:10', arrivalTime: '03:05', arrivalDays: 1 }),
  ],
  return: [leg('MED', 'ALG', '2027-03-06', { departureTime: '09:00', arrivalTime: '13:00' })],
};
const change = (over: Partial<typeof viaIstanbul>) => flightProblem({ ...viaIstanbul, ...over });

describe('dates of a flight', () => {
  it('accepts stops, a night flight, and times not known yet', () => {
    expect(flightProblem(viaIstanbul)).toBeNull();
    expect(flightProblem({ outbound: [leg('ALG', 'JED', '2027-02-20')], return: [leg('JED', 'ALG', '2027-02-20')] })).toBeNull();
  });

  it('refuses a plane that lands before it leaves, or goes nowhere', () => {
    expect(change({ outbound: [leg('ALG', 'JED', '2027-02-20', { departureTime: '21:30', arrivalTime: '04:10' })] })).toContain('الذهاب');
    expect(change({ outbound: [leg('ALG', 'JED', '2027-02-20', { departureTime: '21:30', arrivalTime: '21:30' })] })).not.toBeNull();
    expect(change({ outbound: [leg('ALG', 'JED', '2027-02-20', { departureTime: '21:30', arrivalTime: '04:10', arrivalDays: 1 })] })).toBeNull();
    expect(change({ return: [leg('Alger', 'alger', '2027-03-06')] })).toContain('العودة');
  });

  it('refuses a plane that leaves before the one before it lands', () => {
    const [first, second] = viaIstanbul.outbound;
    expect(change({ outbound: [first, { ...second, departureTime: '20:00' }] })).toContain('الذهاب (الرحلة 2)');
    expect(change({ return: [leg('JED', 'ALG', '2027-02-20')] })).toContain('العودة'); // still in the air
    expect(change({ return: [leg('JED', 'ALG', '2027-02-21', { departureTime: '02:00' })] })).toContain('العودة');
    expect(change({ return: [leg('JED', 'ALG', '2027-02-21')] })).toBeNull();
    expect(inLanguage('fr', () => change({ return: [leg('JED', 'ALG', '2027-02-20')] }))).toBe('Retour\u00a0: le départ est avant l’arrivée du vol précédent');
  });
});

it('a programme takes its trip from the first and last planes', () => {
  expect(tripOf(viaIstanbul)).toEqual({
    airline: 'Turkish Airlines',
    departure: dateOnly('2027-02-20'),
    departureTime: '15:00',
    departurePort: 'ALG',
    arrivalPort: 'JED',
    returnDate: dateOnly('2027-03-06'),
    returnTime: '09:00',
  });
  expect(legsInWords(viaIstanbul.outbound)).toBe('Turkish Airlines TK 654 ALG - IST 2027-02-20 15:00-20:30 / TK 96 IST - JED 2027-02-20 23:10-03:05 +1');
});

describe('seats', () => {
  const plane = (id: string, seats: number | null, taken: number) => ({ id, seats, taken });
  const programme = (capacity: number, booked: number, flight: ReturnType<typeof plane> | null = null) => ({ capacity, booked, flight });

  it('a programme sells its own seats, as long as the plane has as many', () => {
    expect(freeSeats(programme(50, 20))).toBe(30);
    expect(freeSeats(programme(50, 20, plane('a', null, 20)))).toBe(30); // not counted
    expect(freeSeats(programme(50, 20, plane('a', 60, 55)))).toBe(5);
    expect(freeSeats(programme(50, 20, plane('a', 60, 61)))).toBe(0);
    expect(freeSeats(programme(20, 25))).toBe(0);
    expect(freeOnFlight(null)).toBeNull();
  });

  it('seats of a shared plane count once', () => {
    const shared = plane('a', 100, 70);
    expect(totalFreeSeats([programme(60, 40, shared), programme(60, 30, shared)])).toBe(30); // not 20 + 30
    expect(totalFreeSeats([programme(50, 45, shared), programme(35, 25, shared)])).toBe(15); // the programmes have fewer
    expect(totalFreeSeats([programme(60, 40, shared), programme(10, 3), programme(20, 5, plane('b', null, 5))])).toBe(20 + 7 + 15);
    expect(totalFreeSeats([])).toBe(0);
  });
});
