import { IsBoolean, IsIn, Matches, ValidateIf } from 'class-validator';
import { TrimLower, TrimToNull } from '../../common/validation/transforms.js';
import { DATE_ONLY_PATTERN, MSG } from '../../common/validation/rules.js';

/**
 * Plan names, as stored in Agency.plan and in the SubscriptionPlan table.
 * TODO(roadmap step 8): that table exists in the database but not in the
 * Prisma schema; once it is mapped, validate against its rows instead.
 */
export const PLAN_NAMES = ['basic', 'pro', 'enterprise'] as const;

export class AgencyStatusDto {
  @IsBoolean({ message: 'حالة التفعيل يجب أن تكون صحيح أو خطأ' })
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
  @Matches(DATE_ONLY_PATTERN, { message: MSG.date })
  subscriptionEnd: string | null;
}
