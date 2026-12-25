import { SetMetadata } from '@nestjs/common';
import { AGENCY_ADMIN_ROLES } from './roles.js';
import type { Right } from './rights.js';

/**
 * Route access metadata, enforced by the global JwtAuthGuard and RolesGuard
 * (registered in AppModule). Every route requires a signed-in user unless
 * marked @Public(); a route without @Roles() is open to any role.
 */
export const IS_PUBLIC = 'access:public';
export const ROLES = 'access:roles';
export const SYSTEM_ADMIN_ONLY = 'access:system-admin';
export const NEEDS = 'access:needs';

/** No sign-in required (login, register, health check). */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/** Only these roles may call the route. */
export const Roles = (...roles: string[]) => SetMetadata(ROLES, roles);

/** Agency admins only (the platform admin counts as the admin of their own agency). */
export const AdminOnly = () => Roles(...AGENCY_ADMIN_ROLES);

/**
 * Only users with this right (src/common/auth/rights.ts) may call the route;
 * admins have every right. Rights that depend on the request itself (a
 * refund, an expense, a discount) are checked by the services instead.
 */
export const Needs = (right: Right) => SetMetadata(NEEDS, right);

/** The platform operator only (lookups catalogue, agencies, billing). */
export const SystemAdminOnly = () => SetMetadata(SYSTEM_ADMIN_ONLY, true);
