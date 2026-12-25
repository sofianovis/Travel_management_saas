import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsIn, IsOptional, IsUUID, ValidateIf } from 'class-validator';
import { OptionalFlag, OptionalRequiredChoice, OptionalText } from '../../common/validation/fields.js';
import { MSG } from '../../common/validation/rules.js';
import { stack } from '../../common/validation/stack.js';
import { later } from '../../common/i18n/language.js';
import { ROOM_TYPES } from './umrah.dto.js';

/** People moved at once: a whole charter, when a hotel's rooms are emptied. */
const MAX_MOVED = 500;

const PilgrimIds = () =>
  stack(
    IsArray({ message: later('قائمة المعتمرين غير صالحة', 'Liste de pèlerins non valide') }),
    ArrayMinSize(1, { message: later('يرجى اختيار معتمر واحد على الأقل', 'Choisissez au moins un pèlerin') }),
    ArrayMaxSize(MAX_MOVED, { message: later('قائمة المعتمرين طويلة جداً', 'La liste de pèlerins est trop longue') }),
    ArrayUnique({ message: later('المعتمر مكرر في القائمة', 'Un pèlerin figure deux fois dans la liste') }),
    IsUUID('all', { each: true, message: later('المعتمر غير صالح', 'Pèlerin non valide') }),
  );

/** `POST /umrah/stays/:stayId/rooms`: one more room, with the people who move into it. */
export class AddRoomDto {
  @IsIn(ROOM_TYPES, { message: later('اختر نوع الغرفة', 'Choisissez le type de chambre') })
  roomType: string;

  @IsOptional()
  @PilgrimIds()
  pilgrimIds?: string[];
}

/** `PATCH /umrah/stays/:stayId/rooms/:roomId`: its type, or the number the hotel gave. */
export class ChangeRoomDto {
  @OptionalRequiredChoice(ROOM_TYPES) roomType?: string;
  @OptionalText(20) number?: string | null;
}

/** `PATCH /umrah/stays/:stayId/places`: puts people in a room, or takes them out of theirs (null). */
export class MoveDto {
  @PilgrimIds()
  pilgrimIds: string[];

  @ValidateIf((dto: MoveDto) => dto.roomId !== null)
  @IsUUID('all', { message: MSG.invalidChoice })
  roomId: string | null;
}

/** `POST /umrah/stays/:stayId/proposal`: `again` removes the hotel's rooms first. */
export class ProposeDto {
  @OptionalFlag() again?: boolean;
}

/** `POST /umrah/stays/:stayId/copy`: the same rooms as in another hotel of the programme. */
export class CopyRoomsDto {
  @IsUUID('all', { message: later('اختر الفندق', 'Choisissez l’hôtel') })
  fromStayId: string;
}
