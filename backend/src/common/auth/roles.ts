/**
 * User roles, stored as text in `User.role` and guarded by a database CHECK
 * (User_role_check, prisma/MIGRATIONS.md) that must list exactly these values.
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


/** Roles with full access to their own agency (the platform admin administers their own agency too). */
export const AGENCY_ADMIN_ROLES = [Role.Admin, Role.SuperAdmin] as const;

export const isAgencyAdmin = (user: { role: string }) => (AGENCY_ADMIN_ROLES as readonly string[]).includes(user.role);
