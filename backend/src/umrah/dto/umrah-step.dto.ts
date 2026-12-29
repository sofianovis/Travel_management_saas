import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsIn, IsUUID } from 'class-validator';
import { OptionalPastDate, OptionalRequiredChoice, OptionalText } from '../../common/validation/fields.js';
import { MSG } from '../../common/validation/rules.js';
import { later } from '../../common/i18n/language.js';
import { FOLLOW_UP_STEPS, STEP_STATES } from '../umrah-steps.js';

/** Pilgrims whose step can be changed at once: a whole charter. */
export const MAX_STEP_PILGRIMS = 500;

/** `PATCH /umrah/:id/steps`: one step of one or many pilgrims of a programme. What is left out stays as it is. */
export class StepChangeDto {
  @IsIn(FOLLOW_UP_STEPS, { message: MSG.invalidChoice })
  step: string;

  @IsArray({ message: later('قائمة المعتمرين غير صالحة', 'Liste de pèlerins non valide') })
  @ArrayMinSize(1, { message: later('يرجى اختيار معتمر واحد على الأقل', 'Choisissez au moins un pèlerin') })
  @ArrayMaxSize(MAX_STEP_PILGRIMS, { message: later('قائمة المعتمرين طويلة جداً', 'La liste de pèlerins est trop longue') })
  @ArrayUnique({ message: later('المعتمر مكرر في القائمة', 'Un pèlerin figure deux fois dans la liste') })
  @IsUUID('all', { each: true, message: later('المعتمر غير صالح', 'Pèlerin non valide') })
  pilgrimIds: string[];

  @OptionalRequiredChoice(STEP_STATES) state?: string;
  @OptionalText(50) number?: string | null;
  /** The day it reached this state (a visa: its day of issue). Today when only the state is sent. */
  @OptionalPastDate(later('تاريخ الخطوة', 'Date de l’étape')) date?: string | null;
}
