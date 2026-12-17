import { IsOptional, IsString, MaxLength } from 'class-validator';
import { PageQueryDto } from '../../common/pagination.js';
import { CalendarDate } from '../../common/validation/fields.js';
import { MSG } from '../../common/validation/rules.js';
import { stack } from '../../common/validation/stack.js';
import { TrimToUndefined } from '../../common/validation/transforms.js';

/** Optional text in a query string: "" means no filter. */
const OptionalFilter = (max: number) =>
  stack(IsOptional(), TrimToUndefined(), IsString({ message: MSG.string }), MaxLength(max, { message: MSG.tooLong(max) }));
const OptionalDay = () => stack(IsOptional(), TrimToUndefined(), CalendarDate());

/** `GET /activity`: one page of the agency's audit trail. */
export class ListActivityQueryDto extends PageQueryDto {
  @OptionalFilter(50) branchId?: string;
  /** Matches the action, its details or the person's name (case-insensitive). */
  @OptionalFilter(100) search?: string;
  /** What one person did. */
  @OptionalFilter(50) userId?: string;
  /** Days in Algeria, both included. */
  @OptionalDay() from?: string;
  @OptionalDay() to?: string;
}
