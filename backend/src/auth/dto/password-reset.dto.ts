import { IsEmail, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { NewPassword } from '../../common/validation/fields.js';
import { Trim } from '../../common/validation/transforms.js';
import { MSG } from '../../common/validation/rules.js';
import { later } from '../../common/i18n/language.js';

/** `POST /auth/password-reset`: "forgot password", the address to send the link to. */
export class PasswordResetRequestDto {
  @Trim()
  @IsEmail({}, { message: later('البريد الإلكتروني غير صالح', 'Adresse e-mail non valide') })
  @MaxLength(254, { message: MSG.tooLong(254) })
  email: string;
}

/** `POST /auth/password-reset/confirm`: the secret from the link, and the new password. */
export class PasswordResetConfirmDto {
  // Any wrong value gets the same "link no longer valid" from the service.
  @IsNotEmpty({ message: later('الرابط غير مكتمل. افتحه من الرسالة من جديد.', 'Le lien est incomplet. Rouvrez-le depuis le message.') })
  @IsString({ message: MSG.string })
  @MaxLength(200, { message: MSG.tooLong(200) })
  token: string;

  @NewPassword() password: string;
}
