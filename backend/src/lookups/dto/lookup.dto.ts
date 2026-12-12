import { IsString, Length, Matches } from 'class-validator';
import { Trim, TrimUpper } from '../../common/validation/transforms.js';
import { MSG } from '../../common/validation/rules.js';

/**
 * Platform-wide catalogue entries used by the bookings and Umrah forms.
 * Codes are stored upper-case; the existing rows ("tur", "qar") fit once
 * upper-cased.
 *
 * The lookups page also sends hotel `stars` and airport `city`/`country`.
 * Those columns do not exist, which made every hotel and airport creation
 * fail; they are now ignored until the data model decides on them.
 */
export class CreateAirlineDto {
  @Trim()
  @IsString({ message: MSG.string })
  @Length(1, 120, { message: 'اسم شركة الطيران مطلوب (120 حرفاً كحد أقصى)' })
  name: string;

  /** IATA (2 characters, e.g. AH) or ICAO (3 letters, e.g. DAH) code. */
  @TrimUpper()
  @Matches(/^[A-Z0-9]{2,3}$/, { message: 'رمز شركة الطيران يتكون من حرفين أو ثلاثة (مثل AH)' })
  code: string;
}

export class CreateHotelDto {
  @Trim()
  @IsString({ message: MSG.string })
  @Length(1, 160, { message: 'اسم الفندق مطلوب (160 حرفاً كحد أقصى)' })
  name: string;

  @Trim()
  @IsString({ message: MSG.string })
  @Length(1, 80, { message: 'المدينة مطلوبة (80 حرفاً كحد أقصى)' })
  city: string;
}

export class CreateAirportDto {
  @Trim()
  @IsString({ message: MSG.string })
  @Length(1, 160, { message: 'اسم المطار مطلوب (160 حرفاً كحد أقصى)' })
  name: string;

  /** IATA (3 letters, e.g. ALG) or ICAO (4 letters, e.g. DAAG) code. */
  @TrimUpper()
  @Matches(/^[A-Z]{3,4}$/, { message: 'رمز المطار يتكون من 3 أو 4 أحرف (مثل ALG)' })
  code: string;
}
