import { PartialType } from '@nestjs/mapped-types';
import { IsOptional, IsString, Length, Matches, MaxLength } from 'class-validator';
import { Trim, TrimToNull } from '../../common/validation/transforms.js';
import { PHONE_PATTERN, MSG } from '../../common/validation/rules.js';
import { later } from '../../common/i18n/language.js';
import { OptionalBase, type Base } from '../../common/saving/record-edits.js';

/**
 * Branch fields an agency admin may set. `isMain` and `agencyId` are not
 * accepted: the main branch is created at registration and the agency always
 * comes from the caller's token.
 */
export class CreateBranchDto {
  @Trim()
  @IsString({ message: MSG.string })
  @Length(2, 100, { message: later('اسم الفرع يجب أن يكون بين 2 و 100 حرف', 'Nom de la succursale : entre 2 et 100 caractères') })
  name: string;

  @IsOptional()
  @TrimToNull()
  @IsString({ message: MSG.string })
  @MaxLength(300, { message: MSG.tooLong(300) })
  address?: string | null;

  @IsOptional()
  @TrimToNull()
  @Matches(PHONE_PATTERN, { message: later('رقم الهاتف غير صالح', 'Numéro de téléphone non valide') })
  phone?: string | null;
}

export class UpdateBranchDto extends PartialType(CreateBranchDto) {
  /** What the fields sent held when the page read them (docs/SAVING.md). */
  @OptionalBase() base?: Base;
}
