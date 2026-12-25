import { IsBoolean, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { MSG } from '../../common/validation/rules.js';
import { Trim } from '../../common/validation/transforms.js';
import { later } from '../../common/i18n/language.js';

export const TASK_MAX_LENGTH = 200;

export class CreateTaskDto {
  @Trim()
  @IsString({ message: MSG.string })
  @IsNotEmpty({ message: later('اكتب المهمة أولاً', 'Écrivez d’abord la tâche') })
  @MaxLength(TASK_MAX_LENGTH, { message: MSG.tooLong(TASK_MAX_LENGTH) })
  text: string;
}

export class UpdateTaskDto {
  @IsBoolean({ message: later('حالة المهمة غير صالحة', 'État de la tâche non valide') })
  done: boolean;
}
