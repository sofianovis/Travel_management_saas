import { IsBoolean, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { MSG } from '../../common/validation/rules.js';
import { Trim } from '../../common/validation/transforms.js';

export const TASK_MAX_LENGTH = 200;

export class CreateTaskDto {
  @Trim()
  @IsString({ message: MSG.string })
  @IsNotEmpty({ message: 'اكتب المهمة أولاً' })
  @MaxLength(TASK_MAX_LENGTH, { message: MSG.tooLong(TASK_MAX_LENGTH) })
  text: string;
}

export class UpdateTaskDto {
  @IsBoolean({ message: 'حالة المهمة غير صالحة' })
  done: boolean;
}
