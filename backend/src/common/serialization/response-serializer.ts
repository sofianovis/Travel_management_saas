import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Observable, map } from 'rxjs';
import type { AuthUser } from '../auth/auth-user.js';
import { can, type Right } from '../auth/rights.js';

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
  'payBefore',
  'departure',
  'arrival',
  'dateOfBirth',
  'passportIssue',
  'passportExpiry',
  'passportExpected',
  'meningitisDate',
  'licenceExpiry',
  'insuranceExpiry',
]);

/**
 * An Umrah programme's costs per person, from which its profit is worked out:
 * shown to, and set by, those with 'profit.view' only. The spec compares this
 * list with the database's columns, so a new cost cannot be forgotten here.
 */
export const UMRAH_COST_FIELDS = [
  'costFlight',
  'costFlightInfant',
  'costVisa',
  'costHotelQuint',
  'costHotelQuad',
  'costHotelTriple',
  'costHotelDouble',
  'costHotelSingle',
] as const;

/**
 * Fields a user without the matching right never receives (phase 1, piece 3),
 * wherever they appear (lists, details, nested includes). Removing them at the
 * JSON boundary means no endpoint can leak them by mistake.
 */
export const RIGHT_FIELDS: ReadonlyArray<readonly [Right, readonly string[]]> = [
  // GeneralBooking.cost and FinanceTransaction.cost: what a sale cost the agency.
  ['booking.cost', ['cost', 'costBeforeCancel']],
  ['profit.view', UMRAH_COST_FIELDS],
];

/**
 * Never sent to anyone (phase 1, piece 7). Every query already picks user
 * fields one by one; this stops a later `include: { user: true }` from
 * leaking a password hash, a two-step sign-in secret or a stored token hash.
 */
export const NEVER_SENT: readonly string[] = ['password', 'twoFactorSecret', 'codeHash', 'tokenHash'];
const ALWAYS_HIDDEN: ReadonlySet<string> = new Set(NEVER_SENT);

/** The fields to leave out of a response to this user (before sign-in, only NEVER_SENT: public routes send no costs). */
export function hiddenFieldsFor(user: Pick<AuthUser, 'rights'> | undefined): ReadonlySet<string> {
  if (!user) return ALWAYS_HIDDEN;
  return new Set([...NEVER_SENT, ...RIGHT_FIELDS.filter(([right]) => !can(user, right)).flatMap(([, fields]) => fields)]);
}

const isPlainObject = (value: object) => {
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
};

/**
 * Converts database values into the JSON the API has always returned:
 * - Prisma.Decimal (money, numeric(14,2)) -> number. Exact for any amount
 *   the column can hold below ~9e13, i.e. every realistic one.
 * - Date in a DATE_ONLY_FIELDS property -> "YYYY-MM-DD".
 * - Properties in `hidden` (see hiddenFieldsFor; NEVER_SENT by default) are left out.
 * Walks plain objects and arrays only; class instances (StreamableFile,
 * Buffers…) are returned untouched.
 */
export function serializeForResponse(value: unknown, key?: string, hidden: ReadonlySet<string> = ALWAYS_HIDDEN): unknown {
  if (value === null || typeof value !== 'object') return value;
  if (Prisma.Decimal.isDecimal(value)) return (value as Prisma.Decimal).toNumber();
  if (value instanceof Date) {
    return key !== undefined && DATE_ONLY_FIELDS.has(key) && !Number.isNaN(value.getTime())
      ? value.toISOString().slice(0, 10)
      : value;
  }
  if (Array.isArray(value)) return value.map((item) => serializeForResponse(item, key, hidden));
  if (!isPlainObject(value)) return value;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value)) if (!hidden.has(k)) out[k] = serializeForResponse(v, k, hidden);
  return out;
}

/** Global interceptor applying serializeForResponse to every handler result, for the signed-in user. */
@Injectable()
export class ResponseSerializerInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const hidden = hiddenFieldsFor(context.switchToHttp().getRequest<{ user?: AuthUser }>().user);
    return next.handle().pipe(map((body) => serializeForResponse(body, undefined, hidden)));
  }
}
