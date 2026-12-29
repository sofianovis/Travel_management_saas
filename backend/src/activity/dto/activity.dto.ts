import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { later } from '../../common/i18n/language.js';
import { PageQueryDto } from '../../common/pagination.js';
import { CalendarDate } from '../../common/validation/fields.js';
import { MSG } from '../../common/validation/rules.js';
import { stack } from '../../common/validation/stack.js';
import { TrimToUndefined } from '../../common/validation/transforms.js';

/** Optional text in a query string: "" means no filter. */
const OptionalFilter = (max: number) =>
  stack(IsOptional(), TrimToUndefined(), IsString({ message: MSG.string }), MaxLength(max, { message: MSG.tooLong(max) }));
const OptionalDay = () => stack(IsOptional(), TrimToUndefined(), CalendarDate());

/** `GET /activity`: one page of the agency's audit trail. */
export class ListActivityQueryDto extends PageQueryDto {
  @OptionalFilter(50) branchId?: string;
  /** Matches the action, its details or the person's name (case-insensitive). */
  @OptionalFilter(100) search?: string;
  /** What one person did. */
  @OptionalFilter(50) userId?: string;
  /** Days in Algeria, both included. */
  @OptionalDay() from?: string;
  @OptionalDay() to?: string;
}

/** The lists that can be exported to a file. */
export const EXPORTED_LISTS = ['customers', 'bookings', 'finance', 'manifest'] as const;
export type ExportedList = (typeof EXPORTED_LISTS)[number];

/**
 * `POST /activity/exports`: the page asks before it saves a list to a file
 * (phase 1, piece 3). Needs the 'list.export' right, and the export is logged.
 */
export class RecordExportDto {
  @IsIn(EXPORTED_LISTS, { message: later('القائمة غير صالحة', 'Liste non valide') })
  list: ExportedList;

  /** How many lines the file holds. */
  @Type(() => Number)
  @IsInt({ message: later('عدد الأسطر غير صالح', 'Nombre de lignes non valide') })
  @Min(0, { message: later('عدد الأسطر غير صالح', 'Nombre de lignes non valide') })
  @Max(1_000_000, { message: later('عدد الأسطر غير صالح', 'Nombre de lignes non valide') })
  rows: number;

  /** What the list shows (a programme's name, the filters on screen), for the log. */
  @IsOptional()
  @TrimToUndefined()
  @IsString({ message: MSG.string })
  @MaxLength(200, { message: MSG.tooLong(200) })
  subject?: string;
}
