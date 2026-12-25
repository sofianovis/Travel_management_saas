import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { stack } from '../../common/validation/stack.js';
import { Trim } from '../../common/validation/transforms.js';
import { MSG, PASSWORD_MAX_LENGTH } from '../../common/validation/rules.js';
import { later } from '../../common/i18n/language.js';

/**
 * Two-step sign-in (phase 1, piece 7). A code is a 6-digit code from the
 * phone app or a recovery code (XXXXX-XXXXX); its form is checked by the
 * service, which answers "wrong code" either way.
 */
const Code = () =>
  stack(Trim(), IsNotEmpty({ message: later('أدخل الرمز', 'Saisissez le code') }), IsString({ message: MSG.string }), MaxLength(20, { message: MSG.tooLong(20) }));

const Ticket = () =>
  stack(IsNotEmpty({ message: later('أعد تسجيل الدخول', 'Reconnectez-vous') }), IsString({ message: MSG.string }), MaxLength(2000, { message: MSG.tooLong(2000) }));

// No strength rule: it is the current password, which may predate the policy.
const Password = () =>
  stack(
    IsNotEmpty({ message: later('كلمة المرور مطلوبة', 'Le mot de passe est obligatoire') }),
    IsString({ message: MSG.string }),
    MaxLength(PASSWORD_MAX_LENGTH, { message: MSG.tooLong(PASSWORD_MAX_LENGTH) }),
  );

/** `POST /auth/login/setup`: the ticket of a sign-in that must set up two-step sign-in first. */
export class TicketDto {
  @Ticket() ticket: string;
}

/** `POST /auth/login/code` and `/auth/login/enable`: the second step of a sign-in. */
export class TicketCodeDto {
  @Ticket() ticket: string;
  @Code() code: string;
}

/** `POST /auth/two-factor/setup`: the password again before tying a phone to the account. */
export class TwoFactorPasswordDto {
  @Password() password: string;
}

/** `POST /auth/two-factor/enable` and `/auth/two-factor/recovery-codes`. */
export class TwoFactorCodeDto {
  @Code() code: string;
}

/** `POST /auth/two-factor/disable`: both, so neither a stolen password nor an open session is enough. */
export class TwoFactorDisableDto {
  @Password() password: string;
  @Code() code: string;
}
