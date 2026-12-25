import { proposeRooms, type OpenRoom, type Person } from './umrah-room-proposal.js';
import { ROOM_CAPACITY, takesBed, type RoomType } from './umrah-rules.js';
import { isGrown } from './umrah-rooms.js';

const day = (text: string) => new Date(`${text}T00:00:00.000Z`);
const trip = { departure: day('2027-02-20'), returnDate: day('2027-03-06') };
type Over = Partial<Omit<Person, 'dateOfBirth'>> & { born?: number };

/** A man of 47 on his own booking who paid a quad, unless said otherwise. */
const person = (id: string, { born = 1980, ...over }: Over = {}): Person => ({
  id, bookingId: `b-${id}`, kind: 'adult', gender: 'male', roomType: 'quad', mahramId: null, mahramRelation: null, familyId: null,
  dateOfBirth: day(`${born}-01-01`), ...over,
});
const woman = (id: string, over: Over = {}) => person(id, { gender: 'female', ...over });
const child = (id: string, over: Over = {}) => person(id, { kind: 'child_bed', born: 2019, ...over });
const baby = (id: string, over: Over = {}) => person(id, { kind: 'infant', born: 2026, ...over });
const on = (bookingId: string, ...people: Person[]) => people.map((p) => ({ ...p, bookingId }));

const propose = (people: Person[], rooms: OpenRoom[] = []) => proposeRooms(people, rooms, trip, 12);
/** "double: a b", each room's people in alphabetical order; a room that was there starts with its name. */
const read = (people: Person[], rooms: OpenRoom[] = []) =>
  propose(people, rooms).map(({ id, roomType, pilgrimIds }) => `${id ? `${id} ` : ''}${roomType}: ${[...pilgrimIds].sort().join(' ')}`);

describe('a family', () => {
  it('stays together when it fills a room of the type it paid for', () => {
    expect(read(on('x', person('dad'), woman('mum'), woman('girl', { born: 2008 }), person('son', { born: 2005 })))).toEqual(['quad: dad girl mum son']);
    expect(read(on('x', person('dad', { roomType: 'double' }), woman('mum', { roomType: 'double' })))).toEqual(['double: dad mum']);
    // A child with a bed counts, a baby does not.
    expect(read(on('x', person('dad', { roomType: 'triple' }), woman('mum', { roomType: 'triple' }), child('son', { roomType: 'triple' }), baby('zed'))))
      .toEqual(['triple: dad mum son zed']);
  });

  it('is separated otherwise: men with men, women with women', () => {
    const couple = on('x', person('a-man'), woman('a-woman'));
    expect(read(couple)).toEqual(['quad: a-man', 'quad: a-woman']);
    expect(read([...couple, person('b'), woman('c')])).toEqual(['quad: a-man b', 'quad: a-woman c']);
  });

  it('is found by the mahram and the family file too, the closest links first', () => {
    const wife = woman('wife', { roomType: 'double', mahramId: 'man', mahramRelation: 'husband' });
    expect(read([person('man', { roomType: 'double' }), person('other', { roomType: 'double' }), wife])).toEqual(['double: man wife', 'double: other']);
    // One booking of six: the four of the family file fill a room.
    const family = [person('dad'), woman('mum'), person('son', { born: 2005 }), woman('sis', { born: 2007 })].map((p) => ({ ...p, familyId: 'f' }));
    expect(read(on('x', ...family, woman('aunt'), person('friend')))).toEqual(['quad: dad mum sis son', 'quad: aunt', 'quad: friend']);
  });

  it('never puts a man and a woman who are not together in one room', () => {
    // Each is linked to the one in the middle only.
    const chain = [person('man', { roomType: 'triple' }), woman('sister', { roomType: 'triple', mahramId: 'man', mahramRelation: 'brother' }), person('husband', { roomType: 'triple' })];
    chain[1].familyId = chain[2].familyId = 'f';
    expect(read(chain)).toEqual(['triple: husband man sister']);
    const stranger = [chain[0], chain[1], woman('friend', { roomType: 'triple', familyId: 'f' })];
    expect(read(stranger)).toEqual(['triple: man', 'triple: friend sister']);
  });
});

describe('small children', () => {
  const parents = [person('dad'), woman('mum')];

  it('boys go with the father, girls and babies with the mother', () => {
    const people = on('x', ...parents, child('boy'), child('girl', { gender: 'female' }), baby('babyboy'), child('small', { kind: 'child_no_bed', gender: 'female' }));
    // Four beds with the two children: here they fill the room.
    expect(read(people)).toEqual(['quad: babyboy boy dad girl mum small']);
    expect(read(people.map((p) => (p.kind === 'child_bed' ? { ...p, kind: 'child_no_bed' } : p)))).toEqual(['quad: boy dad', 'quad: babyboy girl mum small']);
  });

  it('go with the other parent when one is not on the trip, or has no bed left', () => {
    expect(read(on('x', woman('mum'), child('boy')))).toEqual(['quad: boy mum']);
    expect(read(on('x', person('dad'), child('girl', { gender: 'female' })))).toEqual(['quad: dad girl']);
    const doubles = on('x', person('dad'), woman('mum'), child('boy1'), child('boy2', { born: 2018 })).map((p) => ({ ...p, roomType: 'double' }));
    expect(read(doubles)).toEqual(['double: boy1 dad', 'double: boy2 mum']);
  });

  it('know their parent from a brother, a grandfather or a friend of the booking', () => {
    const boy = child('boy', { kind: 'child_no_bed' });
    const men = on('x', person('brother', { born: 2002, roomType: 'single' }), person('dad', { roomType: 'single' }), person('grandpa', { born: 1948, roomType: 'single' }), boy);
    expect(read(men)).toContain('single: boy dad');
    // The mother was chosen for him: the man of the same booking may be anyone.
    const chosen = on('x', person('man', { roomType: 'single' }), woman('mum', { roomType: 'single' }), { ...boy, mahramId: 'mum', mahramRelation: 'mother' });
    expect(read(chosen)).toContain('single: boy mum');
    // Her husband is the father.
    chosen[1].mahramId = 'man';
    chosen[1].mahramRelation = 'husband';
    expect(read(chosen)).toContain('single: boy man');
  });

  it('are never separated from the parent, even to save a room', () => {
    const mums = ['a', 'b', 'c'].flatMap((name) => on(name, woman(name), child(`${name}1`, { gender: 'female' }), child(`${name}2`, { gender: 'female' })));
    // Nine beds: three rooms would do for women alone, and here three are needed too.
    expect(read(mums)).toEqual(['quad: a a1 a2', 'quad: b b1 b2', 'quad: c c1 c2']);
  });

  it('wait when nobody can take them', () => {
    expect(read([child('alone')])).toEqual([]);
    expect(read(on('x', person('dad', { roomType: 'single' }), child('boy', { roomType: 'single' })))).toEqual(['single: dad']);
  });
});

describe('the fewest rooms', () => {
  const friends = (booking: string, count: number, make = woman) => on(booking, ...Array.from({ length: count }, (_, i) => make(`${booking}${i + 1}`)));

  it('a group is split only when it saves a room', () => {
    // Eight women, two rooms: the two sisters are separated (decided 2026-12-24).
    expect(read([...friends('a', 3), ...friends('b', 3), ...friends('c', 2)])).toEqual(['quad: a1 a2 a3 c1', 'quad: b1 b2 b3 c2']);
    // Two rooms either way: nobody is.
    expect(read([...friends('a', 3), ...friends('b', 3)])).toEqual(['quad: a1 a2 a3', 'quad: b1 b2 b3']);
    expect(read([...friends('a', 2), ...friends('b', 3), ...friends('c', 2), ...friends('d', 1)])).toEqual(['quad: a1 a2 c1 c2', 'quad: b1 b2 b3 d1']);
  });

  it('a group larger than a room fills it first', () => {
    expect(read([...friends('a', 6), ...friends('b', 2)])).toEqual(['quad: a1 a2 a3 a4', 'quad: a5 a6 b1 b2']);
  });

  it('each type of room apart', () => {
    expect(read([person('a'), person('b', { roomType: 'double' }), person('c'), person('d', { roomType: 'single' })])).toEqual(['quad: a c', 'double: b', 'single: d']);
  });
});

describe('the rooms already there', () => {
  it('are filled first, by people of the same sex and type; nobody in them moves', () => {
    const [m1, m2, m3, w1] = [person('m1'), person('m2'), person('m3'), woman('w1')];
    const rooms: OpenRoom[] = [{ id: 'R1', roomType: 'quad', pilgrimIds: ['m1'] }, { id: 'R2', roomType: 'double', pilgrimIds: [] }, { id: 'R3', roomType: 'quad', pilgrimIds: [] }];
    expect(read([m1, m2, m3, w1], rooms)).toEqual(['R1 quad: m2 m3', 'R3 quad: w1']);
    expect(read([m1], rooms)).toEqual([]);
  });

  it('a family room takes nobody else, only the one it was waiting for', () => {
    const family = on('x', person('dad'), woman('mum'), person('son', { born: 2005 }), woman('sis', { born: 2007 }));
    const room = [{ id: 'R1', roomType: 'quad', pilgrimIds: ['dad', 'mum', 'son'] }];
    expect(read([...family, woman('other')], room)).toEqual(['R1 quad: sis', 'quad: other']);
    expect(read([...family.slice(0, 3), woman('other')], room)).toEqual(['quad: other']);
  });

  it('a child joins the parent who has a room, and a room with only a child takes nobody', () => {
    const [mum, girl, boy] = on('x', woman('mum', { roomType: 'double' }), child('girl', { gender: 'female' }), child('boy'));
    expect(read([mum, girl, boy], [{ id: 'R1', roomType: 'double', pilgrimIds: ['mum'] }])).toEqual(['R1 double: girl']);
    expect(read([girl, woman('other')], [{ id: 'R1', roomType: 'quad', pilgrimIds: ['girl'] }])).toEqual(['quad: other']);
  });
});

it('leaves out those whose sex is not on file', () => {
  expect(read([person('a', { gender: null }), person('b'), baby('z', { gender: null, bookingId: 'b-b' })])).toEqual(['quad: b z']);
});

it('someone grown without a bed sleeps with their own people', () => {
  expect(read(on('x', woman('mum'), woman('girl', { kind: 'child_no_bed', born: 2013 }), person('dad')))).toEqual(['quad: girl mum', 'quad: dad']);
});

describe('on any group', () => {
  /** The same numbers at each run. */
  const random = (seed: number) => () => {
    seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
    return seed / 2_147_483_648;
  };
  const crowd = (next: () => number) => {
    const pick = <T>(items: readonly T[]) => items[Math.floor(next() * items.length)];
    const people: Person[] = [];
    while (people.length < 60) {
      const booking = `b${people.length}`;
      const roomType = pick(['quint', 'quad', 'quad', 'triple', 'double', 'single']);
      for (let i = 0, size = 1 + Math.floor(next() * 6); i < size; i++) {
        const kind = i === 0 ? 'adult' : pick(['adult', 'adult', 'adult', 'child_bed', 'child_no_bed', 'infant']);
        const born = { adult: 1955 + Math.floor(next() * 50), child_bed: 2017, child_no_bed: 2021, infant: 2026 }[kind]!;
        people.push(person(`p${people.length}`, { bookingId: booking, roomType, kind, born, gender: next() < 0.03 ? null : pick(['male', 'female']) }));
      }
    }
    return people;
  };

  it('keeps every rule', () => {
    for (let seed = 1; seed <= 150; seed++) {
      const people = crowd(random(seed));
      const byId = new Map(people.map((p) => [p.id, p]));
      const proposed = propose(people).map((room) => ({ ...room, people: room.pilgrimIds.map((id) => byId.get(id)!) }));
      const placed = proposed.flatMap((room) => room.pilgrimIds);
      expect(new Set(placed).size).toBe(placed.length);
      const grown = (p: Person) => isGrown(p, trip, 12);
      for (const { roomType, people: here } of proposed) {
        expect(here.filter((p) => takesBed(p.kind)).length).toBeLessThanOrEqual(ROOM_CAPACITY[roomType as RoomType]);
        const adults = here.filter(grown);
        expect(adults.length).toBeGreaterThan(0);
        expect(adults.every((p) => p.gender !== null && p.roomType === roomType)).toBe(true);
        // A man and a woman in one room are on the same booking.
        const men = adults.filter((p) => p.gender === 'male'), women = adults.filter((p) => p.gender === 'female');
        expect(men.every((man) => women.every((w) => w.bookingId === man.bookingId))).toBe(true);
        // A child is with someone of their own booking.
        for (const kid of here.filter((p) => !grown(p))) expect(adults.some((p) => p.bookingId === kid.bookingId)).toBe(true);
      }
      // Everyone grown who has a sex and a bed is placed.
      const left = people.filter((p) => !placed.includes(p.id));
      expect(left.filter((p) => grown(p) && p.gender && takesBed(p.kind))).toEqual([]);
      // Without children, no room could be saved among those of one sex.
      for (const type of Object.keys(ROOM_CAPACITY)) for (const gender of ['male', 'female']) {
        const rooms = proposed.filter((r) => r.roomType === type && r.people.every((p) => p.gender === gender && p.kind === 'adult'));
        const beds = rooms.reduce((sum, r) => sum + r.people.length, 0);
        expect(rooms.length).toBe(Math.ceil(beds / ROOM_CAPACITY[type as RoomType]));
      }
    }
  }, 20_000); // 150 groups: a second or two, more on a busy machine

  it('gives the same rooms each time, and nothing more once they are accepted', () => {
    const people = crowd(random(7));
    const first = propose(people);
    expect(propose(people)).toEqual(first);
    const rooms = first.map((room, index) => ({ ...room, id: `R${index}` }));
    expect(propose(people, rooms)).toEqual([]);
  });
});
