import { ForbiddenException } from '@nestjs/common';

/**
 * User roles. Stored as plain strings in `User.role` for now; they become a
 * Prisma enum in the data-model step.
 */
export const Role = {
  /** Platform operator (Elnouzalaa staff). Never assignable by an agency. */
  SuperAdmin: 'superadmin',
  /** Agency owner: full access to their own agency. */
  Admin: 'admin',
  BranchManager: 'branch_manager',
  Employee: 'employee',
} as const;

export type Role = (typeof Role)[keyof typeof Role];

/**
 * Roles an agency admin may give to their own staff.
 * `superadmin` is deliberately absent: an agency must never be able to grant
 * platform-wide access (audit finding S1).
 */
export const AGENCY_ASSIGNABLE_ROLES = [Role.Admin, Role.BranchManager, Role.Employee] as const;
export type AgencyAssignableRole = (typeof AGENCY_ASSIGNABLE_ROLES)[number];

/**
 * Platform-only operations (lookups catalogue, agencies, billing).
 * TODO(roadmap step 5): replace with a RolesGuard + @Roles() decorator.
 */
export function assertSystemAdmin(user: { isSystemAdmin?: boolean } | undefined): void {
  if (!user?.isSystemAdmin) throw new ForbiddenException('هذه العملية مخصصة لمدير المنصة فقط');
}
