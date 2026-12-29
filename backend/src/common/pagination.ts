import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';
import { later } from './i18n/language.js';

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
  @IsInt({ message: later('رقم الصفحة غير صالح', 'Numéro de page non valide') })
  @Min(1, { message: later('رقم الصفحة غير صالح', 'Numéro de page non valide') })
  page: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: later('حجم الصفحة غير صالح', 'Taille de page non valide') })
  @Min(1, { message: later('حجم الصفحة غير صالح', 'Taille de page non valide') })
  @Max(MAX_PAGE_SIZE, { message: later(`حجم الصفحة لا يتجاوز ${MAX_PAGE_SIZE}`, `La taille de page ne dépasse pas ${MAX_PAGE_SIZE}`) })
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
