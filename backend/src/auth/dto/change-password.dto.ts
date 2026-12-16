import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { NewPassword } from '../../common/validation/fields.js';
import { MSG, PASSWORD_MAX_LENGTH } from '../../common/validation/rules.js';

/** `POST /auth/password`: a signed-in user changes their own password. */
export class ChangePasswordDto {
  // No length policy here: an older password may predate it.
  @IsNotEmpty({ message: 'كلمة المرور الحالية مطلوبة' })
  @IsString({ message: MSG.string })
  @MaxLength(PASSWORD_MAX_LENGTH, { message: MSG.tooLong(PASSWORD_MAX_LENGTH) })
  currentPassword: string;

  @NewPassword() newPassword: string;
}
