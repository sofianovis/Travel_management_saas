import { Body, Controller, Delete, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AuthUser } from '../common/auth/auth-user.js';
import { AddRoomDto, ChangeRoomDto, CopyRoomsDto, MoveDto, ProposeDto } from './dto/umrah-room.dto.js';
import { UmrahRoomsService } from './umrah-rooms.service.js';

/** The rooms of one hotel of a programme. They are read with it (`GET /umrah/:id`); each change returns them all. */
@Controller('umrah/stays/:stayId')
export class UmrahRoomsController {
  constructor(private readonly rooms: UmrahRoomsService) {}

  @Post('rooms')
  add(@Param('stayId') stayId: string, @Body() dto: AddRoomDto, @CurrentUser() user: AuthUser) {
    return this.rooms.add(stayId, dto, user);
  }

  /** The hotel's number, or another type. */
  @Patch('rooms/:roomId')
  update(@Param('stayId') stayId: string, @Param('roomId') roomId: string, @Body() dto: ChangeRoomDto, @CurrentUser() user: AuthUser) {
    return this.rooms.update(stayId, roomId, dto, user);
  }

  @Delete('rooms/:roomId')
  remove(@Param('stayId') stayId: string, @Param('roomId') roomId: string, @CurrentUser() user: AuthUser) {
    return this.rooms.remove(stayId, roomId, user);
  }

  /** Every room of the hotel. */
  @Delete('rooms')
  clear(@Param('stayId') stayId: string, @CurrentUser() user: AuthUser) {
    return this.rooms.clear(stayId, user);
  }

  /** Puts people in a room, or takes them out of theirs. */
  @Patch('places')
  move(@Param('stayId') stayId: string, @Body() dto: MoveDto, @CurrentUser() user: AuthUser) {
    return this.rooms.move(stayId, dto, user);
  }

  /** Finds a room for those who have none; nobody is moved, unless the hotel is started again. */
  @Post('proposal')
  @HttpCode(200)
  propose(@Param('stayId') stayId: string, @Body() dto: ProposeDto, @CurrentUser() user: AuthUser) {
    return this.rooms.propose(stayId, dto.again ?? false, user);
  }

  /** Replaces the hotel's rooms by those of another hotel of the programme. */
  @Post('copy')
  @HttpCode(200)
  copy(@Param('stayId') stayId: string, @Body() { fromStayId }: CopyRoomsDto, @CurrentUser() user: AuthUser) {
    return this.rooms.copy(stayId, fromStayId, user);
  }
}
