import { IsEmail, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { Trim } from '../../common/validation/transforms.js';
import { MSG } from '../../common/validation/rules.js';
import { later } from '../../common/i18n/language.js';

export class LoginDto {
  @Trim()
  @IsEmail({}, { message: later('البريد الإلكتروني غير صالح', 'Adresse e-mail non valide') })
  @MaxLength(254, { message: MSG.tooLong(254) })
  email: string;

  // No strength rule on login: existing accounts may predate the policy.
  // 128 caps the work bcrypt does on attacker-supplied input.
  @IsNotEmpty({ message: later('كلمة المرور مطلوبة', 'Le mot de passe est obligatoire') })
  @IsString({ message: MSG.string })
  @MaxLength(128, { message: MSG.tooLong(128) })
  password: string;
}
