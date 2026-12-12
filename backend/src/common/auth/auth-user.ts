import type { Role } from './roles.js';

/**
 * The signed-in user, as the JWT strategy puts it on the request.
 * TODO(roadmap step 6): reload role, branch and active flags from the
 * database on each request instead of trusting the token for its lifetime.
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
}
