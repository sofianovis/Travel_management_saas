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
  /** Platform admin id when support is acting as this user (impersonation). */
  impersonatedBy?: string;
}
