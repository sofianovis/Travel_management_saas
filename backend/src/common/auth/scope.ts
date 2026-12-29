import { ForbiddenException } from '@nestjs/common';
import { isAgencyAdmin } from './roles.js';
import { can } from './rights.js';
import type { AuthUser } from './auth-user.js';
import { later } from '../i18n/language.js';

/**
 * The one place that decides which branch a request may read or write.
 *
 * - Agency admins see every branch of their agency, or the one they pick,
 *   and may record work in any branch of the agency (services check that a
 *   chosen branch belongs to the agency).
 * - Staff (employees, branch managers) only see and write their own branch.
 *   Staff without a branch get nothing until an admin assigns one: before,
 *   a missing branch meant no filter, i.e. the whole agency.
 *
 * Customers and Umrah packages have no branch column: they are shared by
 * the agency's branches and are not filtered here.
 */

/** Rows of one agency, optionally narrowed to one branch (`undefined` = all branches). */
export interface ReadScope {
  agencyId: string;
  branchId?: string;
  /** Only the rows this user wrote (journal entries, see journalScope). */
  createdById?: string;
}

const NO_BRANCH = later(
  'لم يتم تعيين فرع لحسابك بعد. يرجى التواصل مع مدير الوكالة.',
  'Votre compte n’est rattaché à aucune succursale. Contactez l’administrateur de l’agence.',
);

/** The staff member's branch, or 403 when they have none. */
function ownBranch(user: AuthUser): string {
  if (!user.branchId) throw new ForbiddenException(NO_BRANCH());
  return user.branchId;
}

/**
 * What a list or detail request may see. `requested` is the `?branchId=`
 * filter ("all" or empty for every branch); staff cannot widen their scope.
 */
export function readScope(user: AuthUser, requested?: string | null): ReadScope {
  if (isAgencyAdmin(user)) {
    return { agencyId: user.agencyId, branchId: requested && requested !== 'all' ? requested : undefined };
  }
  return { agencyId: user.agencyId, branchId: ownBranch(user) };
}

/**
 * The branch new work is recorded in. Admins may choose one (`requested`),
 * otherwise their own branch or none; staff always use their own branch.
 */
export function writeBranch(user: AuthUser, requested?: string | null): string | null {
  if (isAgencyAdmin(user)) return requested ?? user.branchId ?? null;
  return ownBranch(user);
}

/**
 * The part of the money journal a request may see: readScope, narrowed to
 * the entries the user wrote unless they have the 'journal.all' right
 * (phase 1, piece 3). Applies to the finance list, its totals, the
 * dashboard's money and the report alike.
 */
export function journalScope(user: AuthUser, requested?: string | null): ReadScope {
  const scope = readScope(user, requested);
  return can(user, 'journal.all') ? scope : { ...scope, createdById: user.userId };
}

/** Prisma `where` fragment for a ReadScope. */
export function scopeWhere(scope: ReadScope) {
  return {
    agencyId: scope.agencyId,
    ...(scope.branchId ? { branchId: scope.branchId } : {}),
    ...(scope.createdById ? { createdById: scope.createdById } : {}),
  };
}
