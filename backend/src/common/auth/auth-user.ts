import type { Prisma } from '@prisma/client';
import type { Right } from './rights.js';
import type { Role } from './roles.js';

/**
 * The signed-in user, as the JWT strategy puts it on the request.
 * Everything except `impersonatedBy` is read from the database on each
 * request (see JwtStrategy.validate).
 */
export interface AuthUser {
  userId: string;
  email: string;
  role: Role;
  /** Platform operator (role superadmin). */
  isSystemAdmin: boolean;
  agencyId: string;
  /** Null for agency admins without a branch and for staff not yet assigned. */
  branchId: string | null;
  /** What they may do beyond the daily work (effectiveRights: admins have every right). */
  rights: readonly Right[];
  /** Most money they may give back in one day, in DA; null: no limit. */
  refundLimit: Prisma.Decimal | null;
  /** Platform admin id when support is acting as this user (impersonation). */
  impersonatedBy?: string;
}
