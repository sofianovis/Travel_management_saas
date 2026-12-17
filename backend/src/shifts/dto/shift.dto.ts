import { IsOptional, IsString, MaxLength } from 'class-validator';
import { MSG } from '../../common/validation/rules.js';
import { TrimToUndefined } from '../../common/validation/transforms.js';
import { PageQueryDto } from '../../common/pagination.js';
import { OptionalId, RequiredAmount } from '../../common/validation/fields.js';
import { later } from '../../common/i18n/language.js';

/** Opening a till shift: the cash counted in the drawer at the start. */
export class OpenShiftDto {
  @RequiredAmount(later('الرصيد الافتتاحي', 'Fond de caisse'))
  startingCash: number;

  /** Only honoured for agency admins; must belong to the caller's agency. */
  @OptionalId(later('الفرع غير صالح', 'Succursale non valide'))
  branchId?: string | null;
}

/** Closing a till shift: the cash actually counted in the drawer at the end. */
export class CloseShiftDto {
  @RequiredAmount(later('المبلغ الفعلي في الصندوق', 'Montant réel en caisse'))
  actualEndingCash: number;
}

/** `GET /shifts`: one page of the shift history. */
export class ListShiftsQueryDto extends PageQueryDto {
  /** Admins only: one branch, or "all". Staff always see their own (readScope). */
  @IsOptional()
  @IsString({ message: MSG.string })
  @MaxLength(50, { message: MSG.tooLong(50) })
  branchId?: string;

  /** One user's shifts. */
  @IsOptional()
  @TrimToUndefined()
  @IsString({ message: MSG.string })
  @MaxLength(50, { message: MSG.tooLong(50) })
  userId?: string;
}
