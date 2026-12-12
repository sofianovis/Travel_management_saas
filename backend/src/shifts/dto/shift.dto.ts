import { OptionalId, RequiredAmount } from '../../common/validation/fields.js';

/** Opening a till shift: the cash counted in the drawer at the start. */
export class OpenShiftDto {
  @RequiredAmount('الرصيد الافتتاحي')
  startingCash: number;

  /** Only honoured for agency admins; must belong to the caller's agency. */
  @OptionalId('الفرع غير صالح')
  branchId?: string | null;
}

/** Closing a till shift: the cash actually counted in the drawer at the end. */
export class CloseShiftDto {
  @RequiredAmount('المبلغ الفعلي في الصندوق')
  actualEndingCash: number;
}
