import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayNotEmpty, IsArray, IsIn, IsObject, ValidateNested } from 'class-validator';
import { later } from '../../common/i18n/language.js';
import { MSG } from '../../common/validation/rules.js';
import { OptionalDate, OptionalDocumentNumber, OptionalText } from '../../common/validation/fields.js';
import { NIN_LABEL, PASSPORT_LABEL } from './customer.dto.js';

/** Where the lines come from; named in the activity log. */
export const IMPORT_SOURCES = ['passports', 'excel'] as const;
export type ImportSource = (typeof IMPORT_SOURCES)[number];

/** Lines in one request; the page sends a longer list in several. */
export const MAX_IMPORT_ROWS = 100;

const LIST = {
  list: later('الأسطر يجب أن تكون قائمة', 'Les lignes doivent former une liste'),
  empty: later('لا يوجد أي سطر للاستيراد', 'Aucune ligne à importer'),
  tooMany: later(`الحد الأقصى ${MAX_IMPORT_ROWS} سطر في كل طلب`, `${MAX_IMPORT_ROWS} lignes au maximum par envoi`),
  line: later('سطر غير صالح', 'Ligne non valide'),
};

/** What identifies the person of a line. */
export class CheckedRowDto {
  @OptionalText(200) name?: string | null;
  @OptionalText(200) nameLatin?: string | null;
  @OptionalText(50) phone?: string | null;
  @OptionalDate() dateOfBirth?: string | null;
  @OptionalDocumentNumber(PASSPORT_LABEL, 30) passport?: string | null;
  @OptionalDocumentNumber(NIN_LABEL, 30) nin?: string | null;
}

/** `POST /customers/import/check`: which lines are customers the agency already has. */
export class CheckImportDto {
  @IsArray({ message: LIST.list })
  @ArrayNotEmpty({ message: LIST.empty })
  @ArrayMaxSize(MAX_IMPORT_ROWS, { message: LIST.tooMany })
  @ValidateNested({ each: true, message: LIST.line })
  @Type(() => CheckedRowDto)
  rows: CheckedRowDto[];
}

/**
 * `POST /customers/import`: the lines to save, each with the same fields as
 * `POST /customers`. The service validates them one by one, so a wrong line is
 * refused alone instead of the whole list.
 */
export class ImportCustomersDto {
  @IsIn(IMPORT_SOURCES, { message: MSG.invalidChoice })
  source: ImportSource;

  @IsArray({ message: LIST.list })
  @ArrayNotEmpty({ message: LIST.empty })
  @ArrayMaxSize(MAX_IMPORT_ROWS, { message: LIST.tooMany })
  @IsObject({ each: true, message: LIST.line })
  rows: Record<string, unknown>[];
}
