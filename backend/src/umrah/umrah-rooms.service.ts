import { randomUUID } from 'node:crypto';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ActivityService } from '../activity/activity.service.js';
import type { AuthUser } from '../common/auth/auth-user.js';
import { later, say, type Text } from '../common/i18n/language.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { STAY_CITIES } from './dto/umrah.dto.js';
import type { AddRoomDto, ChangeRoomDto, MoveDto } from './dto/umrah-room.dto.js';
import { agencyRules } from './umrah-agency.js';
import { proposeRooms } from './umrah-room-proposal.js';
import { freeBeds, isGrown, nextPosition } from './umrah-rooms.js';
import { lockPackage } from './umrah-seats.js';
import { PILGRIM_ORDER, ROOM_SELECT, roomView } from './umrah-view.js';

type Tx = Prisma.TransactionClient;

/** Activity log: what undoes someone's work. Each move is not recorded. */
const ACTION = 'غرف العمرة';
const CITY_NAMES: Record<(typeof STAY_CITIES)[number], Text> = {
  makkah: later('مكة المكرمة', 'La Mecque'),
  madinah: later('المدينة المنورة', 'Médine'),
  jeddah: later('جدة', 'Djeddah'),
  other: later('مدينة أخرى', 'autre ville'),
};

/** What `lockStay` returns. */
type LockedStay = Awaited<ReturnType<UmrahRoomsService['lockStay']>>;

/**
 * The rooms of each hotel of a programme, and who sleeps in them. Daily work:
 * everyone may arrange them, as before. Two people at work on the same
 * programme wait for each other (lockPackage). Every change returns all the
 * rooms of the hotel, so the page shows what a colleague did meanwhile.
 */
@Injectable()
export class UmrahRoomsService {
  constructor(
    private prisma: PrismaService,
    private activityService: ActivityService,
  ) {}

  add(stayId: string, { roomType, pilgrimIds }: AddRoomDto, { agencyId }: AuthUser) {
    return this.change(stayId, agencyId, async (tx, { pkg, stay }) => {
      const position = nextPosition(stay.rooms.map((room) => room.position));
      const room = await tx.umrahRoom.create({ data: { stayId, position, roomType } });
      if (pilgrimIds) await this.place(tx, pkg, { ...room, places: [] }, pilgrimIds);
    });
  }

  /** People move into a room, from another one or for the first time; or out of theirs. */
  move(stayId: string, { pilgrimIds, roomId }: MoveDto, { agencyId }: AuthUser) {
    return this.change(stayId, agencyId, async (tx, { pkg, stay }) => {
      if (roomId === null) await tx.umrahRoomPlace.deleteMany({ where: { stayId, pilgrimId: { in: pilgrimIds } } });
      else await this.place(tx, pkg, this.roomIn(stay, roomId), pilgrimIds);
    });
  }

  /** The hotel's own number, or another type: never one with fewer beds than the people in it. */
  update(stayId: string, roomId: string, { roomType, number }: ChangeRoomDto, { agencyId }: AuthUser) {
    return this.change(stayId, agencyId, async (tx, { stay }) => {
      const room = this.roomIn(stay, roomId);
      if (roomType && freeBeds(roomType, room.places.map((place) => place.pilgrim)) < 0) throw new ConflictException(say(
        'عدد الأشخاص في الغرفة أكبر من عدد أسرّة هذا النوع: انقل بعضهم أولاً',
        'Il y a plus de personnes dans la chambre que de lits dans ce type : déplacez-en d’abord',
      ));
      if (number && stay.rooms.some((other) => other.id !== roomId && other.number === number)) throw new ConflictException(say(
        `الرقم ${number} مُعطى لغرفة أخرى في هذا الفندق`,
        `Le numéro ${number} est déjà celui d’une autre chambre de cet hôtel`,
      ));
      await tx.umrahRoom.update({ where: { id: roomId }, data: { roomType, number } });
    });
  }

  /** Those who were in it have no room any more. */
  remove(stayId: string, roomId: string, { agencyId }: AuthUser) {
    return this.change(stayId, agencyId, async (tx, { stay }) => {
      await tx.umrahRoom.delete({ where: { id: this.roomIn(stay, roomId).id } });
    });
  }

  /** Starts a hotel again: no rooms left. */
  clear(stayId: string, user: AuthUser) {
    return this.change(stayId, user.agencyId, async (tx) => {
      await tx.umrahRoom.deleteMany({ where: { stayId } });
    }, (locked) => this.log(user, locked, (count, where) => say(
      `حُذفت كل الغرف (${count}): ${where}`,
      `toutes les chambres supprimées (${count}) : ${where}`,
    )));
  }

  /**
   * Finds a room for those who have none (umrah-room-proposal.ts), and moves
   * nobody. Those it cannot place keep waiting: staff see them on the page.
   * `again`: the hotel's rooms are removed first, and everyone is placed anew.
   */
  propose(stayId: string, again: boolean, user: AuthUser) {
    return this.change(stayId, user.agencyId, async (tx, { pkg, stay }) => {
      if (again) await tx.umrahRoom.deleteMany({ where: { stayId } });
      const rooms = again ? [] : stay.rooms;
      const pilgrims = await tx.pilgrim.findMany({
        where: { packageId: pkg.id },
        orderBy: PILGRIM_ORDER,
        select: {
          id: true, bookingId: true, kind: true, roomType: true, mahramId: true, mahramRelation: true,
          customer: { select: { gender: true, dateOfBirth: true, familyId: true } },
        },
      });
      const { childAgeLimit } = await agencyRules(tx, pkg.agencyId);
      const proposed = proposeRooms(
        pilgrims.map(({ customer, ...pilgrim }) => ({ ...pilgrim, ...customer })),
        rooms.map(({ id, roomType, places }) => ({ id, roomType, pilgrimIds: places.map(({ pilgrimId }) => pilgrimId) })),
        pkg,
        childAgeLimit,
      );
      const taken = rooms.map((room) => room.position);
      const added: Prisma.UmrahRoomCreateManyInput[] = [];
      const places = proposed.flatMap(({ id, roomType, pilgrimIds }) => {
        const roomId = id ?? randomUUID();
        if (id === null) {
          const position = nextPosition(taken);
          taken.push(position);
          added.push({ id: roomId, stayId, position, roomType });
        }
        return pilgrimIds.map((pilgrimId) => ({ stayId, roomId, pilgrimId }));
      });
      await tx.umrahRoom.createMany({ data: added });
      await tx.umrahRoomPlace.createMany({ data: places });
    }, (locked) => {
      if (again) this.log(user, locked, (count, where) => say(
        `حُذفت الغرف (${count}) وأُعيد التوزيع الآلي: ${where}`,
        `chambres supprimées (${count}) puis proposées de nouveau : ${where}`,
      ));
    });
  }

  /**
   * The same rooms and people as in another hotel of the programme, in place
   * of those that were there. The numbers are the other hotel's: left out.
   */
  copy(stayId: string, fromStayId: string, user: AuthUser) {
    return this.change(stayId, user.agencyId, async (tx, { pkg }) => {
      const source = fromStayId === stayId ? null : await tx.umrahStay.findFirst({
        where: { id: fromStayId, packageId: pkg.id },
        select: { rooms: { include: { places: true } } },
      });
      if (!source) throw new NotFoundException(say('الفندق غير موجود في هذا البرنامج', 'Hôtel introuvable dans ce programme'));
      if (source.rooms.length === 0) throw new BadRequestException(say('لا توجد غرف لنسخها', 'Il n’y a pas de chambres à copier'));
      await tx.umrahRoom.deleteMany({ where: { stayId } });
      const rooms = source.rooms.map((room) => ({ ...room, id: randomUUID() }));
      await tx.umrahRoom.createMany({ data: rooms.map(({ id, position, roomType }) => ({ id, stayId, position, roomType })) });
      await tx.umrahRoomPlace.createMany({
        data: rooms.flatMap(({ id: roomId, places }) => places.map(({ pilgrimId }) => ({ stayId, roomId, pilgrimId }))),
      });
    }, (locked) => this.log(user, locked, (count, where) => say(
      `استُبدلت الغرف (${count}) بنسخة من فندق آخر: ${where}`,
      `chambres remplacées (${count}) par celles d’un autre hôtel : ${where}`,
    )));
  }

  // ---------------------------------------------------------------------------

  /** Records that the rooms the hotel had are gone; nothing when there were none. */
  private log(user: AuthUser, { pkg, stay }: LockedStay, words: (count: number, where: string) => string) {
    if (stay.rooms.length === 0) return;
    this.activityService.record(user, ACTION, () => words(stay.rooms.length, `${CITY_NAMES[stay.city as keyof typeof CITY_NAMES]()} - ${pkg.name}`));
  }

  /** One change of a hotel's rooms, alone on its programme. `after` runs once it is saved. */
  private async change(
    stayId: string,
    agencyId: string,
    work: (tx: Tx, locked: LockedStay) => Promise<void>,
    after?: (locked: LockedStay) => void,
  ) {
    const { locked, rooms } = await this.prisma.$transaction(async (tx) => {
      const locked = await this.lockStay(tx, stayId, agencyId);
      await work(tx, locked);
      return { locked, rooms: await tx.umrahRoom.findMany({ where: { stayId }, select: ROOM_SELECT, orderBy: { position: 'asc' } }) };
    });
    after?.(locked);
    return rooms.map(roomView);
  }

  /** The stay with its rooms, its programme held until the transaction ends. 404 for another agency's alike. */
  private async lockStay(tx: Tx, stayId: string, agencyId: string) {
    const missing = () => new NotFoundException(say('الفندق غير موجود', 'Hôtel introuvable'));
    const found = await tx.umrahStay.findFirst({ where: { id: stayId, package: { agencyId } }, select: { packageId: true } });
    if (!found) throw missing();
    const pkg = await lockPackage(tx, found.packageId, agencyId);
    // Read again: it may have been removed while waiting.
    const stay = await tx.umrahStay.findUnique({
      where: { id: stayId },
      select: { id: true, city: true, rooms: { orderBy: { position: 'asc' }, include: { places: { select: { pilgrimId: true, pilgrim: { select: { kind: true } } } } } } },
    });
    if (!stay) throw missing();
    return { pkg, stay };
  }

  private roomIn(stay: LockedStay['stay'], roomId: string) {
    const room = stay.rooms.find(({ id }) => id === roomId);
    if (!room) throw new NotFoundException(say('الغرفة غير موجودة: ربما حذفها زميل للتو', 'Chambre introuvable : un collègue vient peut-être de la supprimer'));
    return room;
  }

  /** Puts people of the programme in a room with a bed left for each. */
  private async place(
    tx: Tx,
    pkg: LockedStay['pkg'],
    room: Pick<LockedStay['stay']['rooms'][number], 'id' | 'stayId' | 'roomType' | 'places'>,
    pilgrimIds: string[],
  ) {
    const movers = await tx.pilgrim.findMany({
      where: { packageId: pkg.id, id: { in: pilgrimIds } },
      select: { id: true, kind: true, customer: { select: { name: true, gender: true, dateOfBirth: true } } },
    });
    if (movers.length !== pilgrimIds.length) throw new NotFoundException(say('المعتمر غير موجود في هذا البرنامج', 'Pèlerin introuvable dans ce programme'));

    const { childAgeLimit } = await agencyRules(tx, pkg.agencyId);
    const unknown = movers.find(({ kind, customer }) => !customer.gender && isGrown({ kind, dateOfBirth: customer.dateOfBirth }, pkg, childAgeLimit));
    if (unknown) throw new BadRequestException(say(
      `حدد جنس ${unknown.customer.name} قبل اختيار غرفته`,
      `Indiquez le sexe de ${unknown.customer.name} avant de choisir sa chambre`,
    ));

    const moving = new Set(pilgrimIds);
    const staying = room.places.filter((place) => !moving.has(place.pilgrimId)).map((place) => place.pilgrim);
    if (freeBeds(room.roomType, [...staying, ...movers]) < 0) {
      const free = Math.max(freeBeds(room.roomType, staying), 0);
      throw new ConflictException(say(
        `لا توجد أسرّة كافية في هذه الغرفة (الأسرّة الشاغرة: ${free})`,
        `Il n’y a pas assez de lits dans cette chambre (lits libres : ${free})`,
      ));
    }
    const { id: roomId, stayId } = room;
    await tx.umrahRoomPlace.deleteMany({ where: { stayId, pilgrimId: { in: pilgrimIds } } });
    await tx.umrahRoomPlace.createMany({ data: pilgrimIds.map((pilgrimId) => ({ stayId, roomId, pilgrimId })) });
  }
}
