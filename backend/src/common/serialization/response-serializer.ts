import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Observable, map } from 'rxjs';

/**
 * Columns stored as a calendar date (`@db.Date`, step 8). The API keeps
 * sending them as "YYYY-MM-DD", which is what the pages put in date inputs
 * and compare. Prisma reads such a column as a Date at 00:00 UTC, so the first
 * ten characters of its ISO form are exactly that day.
 *
 * Matched by field name, wherever the record appears (nested includes too).
 * Timestamps (`createdAt`, `openedAt`, `dueDate`…) are not in this list and
 * stay full ISO date-times. A new date-only column must be added here.
 */
export const DATE_ONLY_FIELDS: ReadonlySet<string> = new Set([
  'date',
  'countedOn',
  'returnDate',
  'departure',
  'dateOfBirth',
  'passportIssue',
  'passportExpiry',
]);

const isPlainObject = (value: object) => {
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
};

/**
 * Converts database values into the JSON the API has always returned:
 * - Prisma.Decimal (money, numeric(14,2)) -> number. Exact for any amount
 *   the column can hold below ~9e13, i.e. every realistic one.
 * - Date in a DATE_ONLY_FIELDS property -> "YYYY-MM-DD".
 * Walks plain objects and arrays only; class instances (StreamableFile,
 * Buffers…) are returned untouched.
 */
export function serializeForResponse(value: unknown, key?: string): unknown {
  if (value === null || typeof value !== 'object') return value;
  if (Prisma.Decimal.isDecimal(value)) return (value as Prisma.Decimal).toNumber();
  if (value instanceof Date) {
    return key !== undefined && DATE_ONLY_FIELDS.has(key) && !Number.isNaN(value.getTime())
      ? value.toISOString().slice(0, 10)
      : value;
  }
  if (Array.isArray(value)) return value.map((item) => serializeForResponse(item, key));
  if (!isPlainObject(value)) return value;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value)) out[k] = serializeForResponse(v, k);
  return out;
}

/** Global interceptor applying serializeForResponse to every handler result. */
@Injectable()
export class ResponseSerializerInterceptor implements NestInterceptor {
  intercept(_context: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(map((body) => serializeForResponse(body)));
  }
}
