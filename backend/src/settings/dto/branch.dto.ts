import { PartialType } from '@nestjs/mapped-types';
import { IsOptional, IsString, Length, Matches, MaxLength } from 'class-validator';
import { Trim, TrimToNull } from '../../common/validation/transforms.js';
import { PHONE_PATTERN, MSG } from '../../common/validation/rules.js';

/**
 * Branch fields an agency admin may set. `isMain` and `agencyId` are not
 * accepted: the main branch is created at registration and the agency always
 * comes from the caller's token.
 */
export class CreateBranchDto {
  @Trim()
  @IsString({ message: MSG.string })
  @Length(2, 100, { message: 'اسم الفرع يجب أن يكون بين 2 و 100 حرف' })
  name: string;

  @IsOptional()
  @TrimToNull()
  @IsString({ message: MSG.string })
  @MaxLength(300, { message: MSG.tooLong(300) })
  address?: string | null;

  @IsOptional()
  @TrimToNull()
  @Matches(PHONE_PATTERN, { message: 'رقم الهاتف غير صالح' })
  phone?: string | null;
}

export class UpdateBranchDto extends PartialType(CreateBranchDto) {}
