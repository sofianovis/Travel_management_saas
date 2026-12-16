import { IsIn } from 'class-validator';

/** Languages of the app, as stored in `User.language` (guarded by User_language_check). */
export const LANGUAGES = ['ar', 'fr'] as const;

export class LanguageDto {
  @IsIn(LANGUAGES, { message: 'اللغة المختارة غير متاحة' })
  language: (typeof LANGUAGES)[number];
}
