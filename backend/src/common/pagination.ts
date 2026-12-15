import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

/** Rows per page when the client does not ask; also the frontend default. */
export const DEFAULT_PAGE_SIZE = 25;
/** Upper bound on one page, so a client cannot ask for the whole table. */
export const MAX_PAGE_SIZE = 100;

/**
 * `?page=&pageSize=` for paged lists. Pages start at 1. Query strings are
 * text, so the values are converted to numbers before validation.
 */
export class PageQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'رقم الصفحة غير صالح' })
  @Min(1, { message: 'رقم الصفحة غير صالح' })
  page: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'حجم الصفحة غير صالح' })
  @Min(1, { message: 'حجم الصفحة غير صالح' })
  @Max(MAX_PAGE_SIZE, { message: `حجم الصفحة لا يتجاوز ${MAX_PAGE_SIZE}` })
  pageSize: number = DEFAULT_PAGE_SIZE;
}

/** One page of a list, with what the client needs to draw the pager. */
export interface Page<T> {
  items: T[];
  /** Rows matching the filters, across all pages. */
  total: number;
  page: number;
  pageSize: number;
}

/** Prisma `skip`/`take` for a page query. */
export function pageArgs({ page, pageSize }: PageQueryDto) {
  return { skip: (page - 1) * pageSize, take: pageSize };
}
