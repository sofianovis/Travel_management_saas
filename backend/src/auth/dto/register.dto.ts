import { IsEmail, IsNotEmpty, IsNotIn, IsString, Length, Matches, MaxLength, MinLength } from 'class-validator';
import { Trim, TrimLower } from '../../common/validation/transforms.js';
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  RESERVED_SUBDOMAINS,
  SUBDOMAIN_PATTERN,
  MSG,
} from '../../common/validation/rules.js';

/** Self-service sign-up: creates an agency, its main branch and its admin. */
export class RegisterDto {
  @Trim()
  @IsString({ message: MSG.string })
  @Length(2, 120, { message: 'اسم الوكالة يجب أن يكون بين 2 و 120 حرفاً' })
  agencyName: string;

  @TrimLower()
  @IsString({ message: MSG.string })
  @Matches(SUBDOMAIN_PATTERN, {
    message: 'النطاق الفرعي يجب أن يتكون من 3 إلى 63 حرفاً لاتينياً صغيراً أو رقماً أو شرطة (-)',
  })
  @IsNotIn(RESERVED_SUBDOMAINS, { message: 'هذا النطاق الفرعي محجوز' })
  subdomain: string;

  @Trim()
  @IsString({ message: MSG.string })
  @Length(2, 100, { message: 'اسم المدير يجب أن يكون بين 2 و 100 حرف' })
  adminName: string;

  @Trim()
  @IsEmail({}, { message: 'البريد الإلكتروني غير صالح' })
  @MaxLength(254, { message: MSG.tooLong(254) })
  email: string;

  @IsNotEmpty({ message: 'كلمة المرور مطلوبة' })
  @IsString({ message: MSG.string })
  @MinLength(PASSWORD_MIN_LENGTH, { message: `كلمة المرور يجب أن تتكون من ${PASSWORD_MIN_LENGTH} أحرف على الأقل` })
  @MaxLength(PASSWORD_MAX_LENGTH, { message: MSG.tooLong(PASSWORD_MAX_LENGTH) })
  password: string;
}
