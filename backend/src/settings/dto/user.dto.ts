import { Transform } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsEmail,
  IsIn,
  IsNumber,
  Max,
  Min,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  MaxLength,
  MinLength,
} from 'class-validator';
import { EmptyToUndefined, Trim, TrimToNull } from '../../common/validation/transforms.js';
import { Centimes, MAX_AMOUNT, OptionalId } from '../../common/validation/fields.js';
import { stack } from '../../common/validation/stack.js';
import { RIGHTS, type Right } from '../../common/auth/rights.js';
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, MSG } from '../../common/validation/rules.js';
import { AGENCY_ASSIGNABLE_ROLES, type AgencyAssignableRole } from '../../common/auth/roles.js';
import { later, say } from '../../common/i18n/language.js';
import { OptionalBase, type Base } from '../../common/saving/record-edits.js';

const ROLE_MESSAGE = later('الدور غير صالح', 'Rôle non valide');
const PASSWORD_MESSAGE = later(
  `كلمة المرور يجب أن تتكون من ${PASSWORD_MIN_LENGTH} أحرف على الأقل`,
  `Le mot de passe doit comporter au moins ${PASSWORD_MIN_LENGTH} caractères`,
);

const RIGHTS_MESSAGE = later('قائمة الصلاحيات غير صالحة', 'Liste de droits non valide');
const REFUND_LIMIT = later('حد إرجاع المال اليومي', 'Plafond de remboursement par jour');

/**
 * The person's rights (phase 1, piece 3): a list replaces the role's
 * defaults for this person; null goes back to the role's defaults. Left
 * out: unchanged, except that a new role brings its own defaults.
 */
const OptionalRights = () =>
  stack(
    IsOptional(),
    IsArray({ message: RIGHTS_MESSAGE }),
    ArrayUnique({ message: RIGHTS_MESSAGE }),
    IsIn(RIGHTS, { each: true, message: RIGHTS_MESSAGE }),
  );

/** Most the person may give back in one day; null or "": no limit. */
const OptionalRefundLimit = () =>
  stack(
    Transform(({ value }) => (value === '' ? null : typeof value === 'string' ? Number(value) : value)),
    IsOptional(),
    IsNumber({ allowNaN: false, allowInfinity: false }, { message: () => say(`${REFUND_LIMIT()} يجب أن يكون رقماً`, `${REFUND_LIMIT()} : saisissez un nombre`) }),
    Min(0, { message: () => say(`${REFUND_LIMIT()} لا يمكن أن يكون سالباً`, `${REFUND_LIMIT()} : ne peut pas être négatif`) }),
    Max(MAX_AMOUNT, { message: () => say(`${REFUND_LIMIT()} كبير جداً`, `${REFUND_LIMIT()} : montant trop élevé`) }),
    Centimes(REFUND_LIMIT),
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

  /** Left out: the role's defaults. Ignored for admins, who have every right. */
  @OptionalRights() rights?: Right[] | null;
  @OptionalRefundLimit() refundLimit?: number | null;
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

  @OptionalRights() rights?: Right[] | null;
  @OptionalRefundLimit() refundLimit?: number | null;

  /** What the fields sent held when the page read them (docs/SAVING.md). */
  @OptionalBase() base?: Base;
}

/** `POST /settings/users/:id/reactivate`. Without `branchId`, the account returns to its last branch. */
export class ReactivateUserDto {
  @OptionalId(later('الفرع غير صالح', 'Succursale non valide'))
  branchId?: string | null;
}
