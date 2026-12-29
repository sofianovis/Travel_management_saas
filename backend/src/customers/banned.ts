import { ConflictException, ForbiddenException } from '@nestjs/common';
import { can, type Right } from '../common/auth/rights.js';
import { say } from '../common/i18n/language.js';

/** Customer tag that stops new bookings (set on the customers page). */
export const BLACKLIST_TAG = 'محظور (Blacklist)';

export const isBanned = ({ tags }: { tags: readonly string[] }) => tags.includes(BLACKLIST_TAG);

/**
 * An ordinary booking for a banned customer (decided 2026-12-27): only someone
 * with 'banned.accept' may go on, and only by saying so (`accepted`). Returns
 * whether they just did. An Umrah programme refuses them altogether.
 */
export function assertMayBook(user: { rights: readonly Right[] }, customer: { name: string; tags: readonly string[] }, accepted?: boolean): boolean {
  if (!isBanned(customer)) return false;
  if (!can(user, 'banned.accept')) throw new ForbiddenException(say(
    `العميل (${customer.name}) مدرج في القائمة السوداء. يمكن لمدير وحده الحجز له.`,
    `Le client (${customer.name}) est sur la liste noire. Seul un responsable peut réserver pour lui.`,
  ));
  if (!accepted) throw new ConflictException({
    statusCode: 409,
    error: 'Conflict',
    code: 'customer_banned',
    message: say(
      `العميل (${customer.name}) مدرج في القائمة السوداء: أكّد أنك تقبل الحجز له`,
      `Le client (${customer.name}) est sur la liste noire : confirmez que vous acceptez de réserver pour lui`,
    ),
  });
  return true;
}
