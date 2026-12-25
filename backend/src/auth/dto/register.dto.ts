import { IsEmail, IsNotEmpty, IsNotIn, IsString, Length, Matches, MaxLength, MinLength } from 'class-validator';
import { Trim, TrimLower } from '../../common/validation/transforms.js';
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  RESERVED_SUBDOMAINS,
  SUBDOMAIN_PATTERN,
  MSG,
} from '../../common/validation/rules.js';
import { later } from '../../common/i18n/language.js';

/** Self-service sign-up: creates an agency, its main branch and its admin. */
export class RegisterDto {
  @Trim()
  @IsString({ message: MSG.string })
  @Length(2, 120, { message: later('اسم الوكالة يجب أن يكون بين 2 و 120 حرفاً', 'Nom de l’agence : entre 2 et 120 caractères') })
  agencyName: string;

  @TrimLower()
  @IsString({ message: MSG.string })
  @Matches(SUBDOMAIN_PATTERN, {
    message: later(
      'النطاق الفرعي يجب أن يتكون من 3 إلى 63 حرفاً لاتينياً صغيراً أو رقماً أو شرطة (-)',
      'Sous-domaine : de 3 à 63 lettres latines minuscules, chiffres ou tirets (-)',
    ),
  })
  @IsNotIn(RESERVED_SUBDOMAINS, { message: later('هذا النطاق الفرعي محجوز', 'Ce sous-domaine est réservé') })
  subdomain: string;

  @Trim()
  @IsString({ message: MSG.string })
  @Length(2, 100, { message: later('اسم المدير يجب أن يكون بين 2 و 100 حرف', 'Nom de l’administrateur : entre 2 et 100 caractères') })
  adminName: string;

  @Trim()
  @IsEmail({}, { message: later('البريد الإلكتروني غير صالح', 'Adresse e-mail non valide') })
  @MaxLength(254, { message: MSG.tooLong(254) })
  email: string;

  @IsNotEmpty({ message: later('كلمة المرور مطلوبة', 'Le mot de passe est obligatoire') })
  @IsString({ message: MSG.string })
  @MinLength(PASSWORD_MIN_LENGTH, { message: later(
    `كلمة المرور يجب أن تتكون من ${PASSWORD_MIN_LENGTH} أحرف على الأقل`,
    `Le mot de passe doit comporter au moins ${PASSWORD_MIN_LENGTH} caractères`,
  ) })
  @MaxLength(PASSWORD_MAX_LENGTH, { message: MSG.tooLong(PASSWORD_MAX_LENGTH) })
  password: string;
}
