import {
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  MaxLength,
  MinLength,
} from 'class-validator';
import { EmptyToUndefined, Trim, TrimToNull } from '../../common/validation/transforms.js';
import { OptionalId } from '../../common/validation/fields.js';
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, MSG } from '../../common/validation/rules.js';
import { AGENCY_ASSIGNABLE_ROLES, type AgencyAssignableRole } from '../../common/auth/roles.js';
import { later } from '../../common/i18n/language.js';

const ROLE_MESSAGE = later('الدور غير صالح', 'Rôle non valide');
const PASSWORD_MESSAGE = later(
  `كلمة المرور يجب أن تتكون من ${PASSWORD_MIN_LENGTH} أحرف على الأقل`,
  `Le mot de passe doit comporter au moins ${PASSWORD_MIN_LENGTH} caractères`,
);

/** Staff account created by an agency admin. */
export class CreateUserDto {
  @Trim()
  @IsString({ message: MSG.string })
  @Length(2, 100, { message: later('اسم الموظف يجب أن يكون بين 2 و 100 حرف', 'Nom : entre 2 et 100 caractères') })
  name: string;

  @Trim()
  @IsEmail({}, { message: later('البريد الإلكتروني غير صالح', 'Adresse e-mail non valide') })
  @MaxLength(254, { message: MSG.tooLong(254) })
  email: string;

  @IsNotEmpty({ message: later('كلمة المرور مطلوبة', 'Le mot de passe est obligatoire') })
  @IsString({ message: MSG.string })
  @MinLength(PASSWORD_MIN_LENGTH, { message: PASSWORD_MESSAGE })
  @MaxLength(PASSWORD_MAX_LENGTH, { message: MSG.tooLong(PASSWORD_MAX_LENGTH) })
  password: string;

  /** Never `superadmin`: see AGENCY_ASSIGNABLE_ROLES. */
  @IsOptional()
  @IsIn(AGENCY_ASSIGNABLE_ROLES, { message: ROLE_MESSAGE })
  role?: AgencyAssignableRole;

  /** Must be a branch of the caller's agency (checked in the service). */
  @IsOptional()
  @TrimToNull()
  @IsUUID('all', { message: later('الفرع غير صالح', 'Succursale non valide') })
  branchId?: string | null;
}

/**
 * Editing a staff account. Every field is optional; an empty password means
 * "keep the current password" (the form sends "" when left blank).
 */
export class UpdateUserDto {
  @IsOptional()
  @Trim()
  @IsString({ message: MSG.string })
  @Length(2, 100, { message: later('اسم الموظف يجب أن يكون بين 2 و 100 حرف', 'Nom : entre 2 et 100 caractères') })
  name?: string;

  @IsOptional()
  @Trim()
  @IsEmail({}, { message: later('البريد الإلكتروني غير صالح', 'Adresse e-mail non valide') })
  @MaxLength(254, { message: MSG.tooLong(254) })
  email?: string;

  @IsOptional()
  @EmptyToUndefined()
  @IsString({ message: MSG.string })
  @MinLength(PASSWORD_MIN_LENGTH, { message: PASSWORD_MESSAGE })
  @MaxLength(PASSWORD_MAX_LENGTH, { message: MSG.tooLong(PASSWORD_MAX_LENGTH) })
  password?: string;

  @IsOptional()
  @IsIn(AGENCY_ASSIGNABLE_ROLES, { message: ROLE_MESSAGE })
  role?: AgencyAssignableRole;

  @IsOptional()
  @TrimToNull()
  @IsUUID('all', { message: later('الفرع غير صالح', 'Succursale non valide') })
  branchId?: string | null;
}


/** `POST /settings/users/:id/reactivate`. Without `branchId`, the account returns to its last branch. */
export class ReactivateUserDto {
  @OptionalId(later('الفرع غير صالح', 'Succursale non valide'))
  branchId?: string | null;
}
