import { IsBoolean, IsIn, ValidateIf } from 'class-validator';
import { TrimLower, TrimToNull } from '../../common/validation/transforms.js';
import { CalendarDate } from '../../common/validation/fields.js';
import { MSG } from '../../common/validation/rules.js';
import { later } from '../../common/i18n/language.js';

/**
 * Plan names, as stored in Agency.plan and in the SubscriptionPlan table.
 * Also guarded by a database CHECK on Agency.plan (prisma/MIGRATIONS.md).
 * TODO(system-admin billing): validate against SubscriptionPlan rows once the
 * admin pages use that table.
 */
export const PLAN_NAMES = ['basic', 'pro', 'enterprise'] as const;

export class AgencyStatusDto {
  @IsBoolean({ message: later('حالة التفعيل يجب أن تكون صحيح أو خطأ', 'L’état d’activation doit être vrai ou faux') })
  isActive: boolean;
}

export class AgencyPlanDto {
  @TrimLower()
  @IsIn(PLAN_NAMES, { message: MSG.invalidChoice })
  plan: string;
}

/** End of the paid period, `YYYY-MM-DD`; null or "" removes it (no end date). */
export class AgencySubscriptionDto {
  @TrimToNull()
  @ValidateIf((dto: AgencySubscriptionDto) => dto.subscriptionEnd !== null)
  @CalendarDate()
  subscriptionEnd: string | null;
}
