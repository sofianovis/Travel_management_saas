import { PartialType } from '@nestjs/mapped-types';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsString, Length, ValidateNested } from 'class-validator';
import { later } from '../../common/i18n/language.js';
import { OptionalBase, type Base } from '../../common/saving/record-edits.js';
import { CalendarDate, OptionalDate, OptionalText, OptionalTime, OptionalWhole } from '../../common/validation/fields.js';
import { MSG } from '../../common/validation/rules.js';
import { stack } from '../../common/validation/stack.js';
import { Trim } from '../../common/validation/transforms.js';
import { SeasonQueryDto } from './umrah.dto.js';

/** Stored values and limits; also database CHECKs (db-guards.spec.ts compares them). */
export const FLIGHT_DIRECTIONS = ['outbound', 'return'] as const;
export const FLIGHT_SEATS = { min: 1, max: 1000 } as const;
/** Planes each way: a direct flight is one, and up to three stops add one each. */
export const MAX_LEGS = 4;
/** Days between leaving and landing: 1 for a night flight. */
export const ARRIVAL_DAYS = { min: 0, max: 2 } as const;

const Airport = () =>
  stack(Trim(), IsString({ message: MSG.string }), Length(1, 200, { message: later('أدخل المطار (200 حرف كحد أقصى)', 'Indiquez l’aéroport (200 caractères au maximum)') }));

/** One plane, with the dates and times of each airport. */
export class UmrahFlightLegDto {
  @OptionalText(100) airline?: string | null;
  /** "AH 5480"; stored in capitals. */
  @OptionalText(20) number?: string | null;

  @Airport() origin: string;
  @Airport() destination: string;

  @Trim() @CalendarDate() date: string;
  @OptionalTime() departureTime?: string | null;
  @OptionalTime() arrivalTime?: string | null;

  @OptionalWhole(ARRIVAL_DAYS, later('يوم الوصول غير صالح', 'Jour d’arrivée non valide'), { required: true })
  arrivalDays?: number;
}

const NO_LEG = later('أدخل رحلة الذهاب ورحلة العودة', 'Indiquez le vol aller et le vol retour');

const Legs = () =>
  stack(
    IsArray({ message: NO_LEG }),
    ArrayMinSize(1, { message: NO_LEG }),
    ArrayMaxSize(MAX_LEGS, { message: later(`لا يمكن إدخال أكثر من ${MAX_LEGS - 1} توقفات في كل اتجاه`, `Pas plus de ${MAX_LEGS - 1} escales par trajet`) }),
    ValidateNested({ each: true, message: later('بيانات الرحلة الجوية غير صالحة', 'Vol non valide') }),
    Type(() => UmrahFlightLegDto),
  );

/** `POST /umrah/flights`. */
export class UmrahFlightDto {
  /** Seats bought; "" or null: not counted. */
  @OptionalWhole(FLIGHT_SEATS, later(
    `عدد المقاعد يجب أن يكون بين ${FLIGHT_SEATS.min} و ${FLIGHT_SEATS.max}`,
    `Le nombre de places doit être compris entre ${FLIGHT_SEATS.min} et ${FLIGHT_SEATS.max}`,
  ))
  seats?: number | null;

  /** For the staff only, such as the airline's booking number. */
  @OptionalText(500) notes?: string | null;

  @Legs() outbound: UmrahFlightLegDto[];
  @Legs() return: UmrahFlightLegDto[];
}

/** `PATCH /umrah/flights/:id`: what is left out stays; the planes of one way are sent together. */
export class UpdateUmrahFlightDto extends PartialType(UmrahFlightDto) {
  /** What the fields sent held when the page read them (docs/SAVING.md). */
  @OptionalBase() base?: Base;
}

/** `GET /umrah/flights`: every flight, those of a season, or those leaving from a day on. */
export class ListFlightsQueryDto extends SeasonQueryDto {
  @OptionalDate() from?: string | null;
}
