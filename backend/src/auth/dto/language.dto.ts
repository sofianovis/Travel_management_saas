import { IsIn } from 'class-validator';
import { later } from '../../common/i18n/language.js';

/** Languages of the app, as stored in `User.language` (guarded by User_language_check). */
export const LANGUAGES = ['ar', 'fr'] as const;

export class LanguageDto {
  @IsIn(LANGUAGES, { message: later('اللغة المختارة غير متاحة', 'La langue choisie n’est pas disponible') })
  language: (typeof LANGUAGES)[number];
}
