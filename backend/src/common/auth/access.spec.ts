import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AdminOnly, Public, SystemAdminOnly } from './access.decorators.js';
import { RolesGuard } from './guards.js';
import { readScope, scopeWhere, writeBranch } from './scope.js';
import type { AuthUser } from './auth-user.js';

const user = (role: AuthUser['role'], branchId: string | null = 'b-own', isSystemAdmin = false): AuthUser => ({
  userId: 'u1', email: 'x@example.invalid', role, isSystemAdmin, agencyId: 'ag1', branchId,
});

/** A fake request context for a handler of a decorated controller class. */
function contextFor(handler: (...args: never[]) => unknown, controller: new () => unknown, requestUser?: AuthUser) {
  return {
    getHandler: () => handler,
    getClass: () => controller,
    switchToHttp: () => ({ getRequest: () => ({ user: requestUser }) }),
  } as unknown as ExecutionContext;
}

class Demo {
  open() {}
  @AdminOnly() remove() {}
  @SystemAdminOnly() platform() {}
  @Public() health() {}
}

describe('RolesGuard', () => {
  const guard = new RolesGuard(new Reflector());
  const can = (method: keyof Demo, u?: AuthUser) => guard.canActivate(contextFor(Demo.prototype[method], Demo, u));

  it('routes without @Roles are open to every signed-in role', () => {
    expect(can('open', user('employee'))).toBe(true);
  });

  it('@AdminOnly: agency admins (and the platform admin) only; branch managers are staff', () => {
    expect(can('remove', user('admin'))).toBe(true);
    expect(can('remove', user('superadmin', null, true))).toBe(true);
    expect(() => can('remove', user('branch_manager'))).toThrow(ForbiddenException);
    expect(() => can('remove', user('employee'))).toThrow(ForbiddenException);
  });

  it('@SystemAdminOnly: an agency admin is not a platform admin', () => {
    expect(() => can('platform', user('admin'))).toThrow(ForbiddenException);
    expect(can('platform', user('superadmin', null, true))).toBe(true);
  });

  it('@Public routes need no user', () => {
    expect(can('health')).toBe(true);
  });
});

describe('scope', () => {
  it('admins read every branch, or the one they pick', () => {
    expect(readScope(user('admin'))).toEqual({ agencyId: 'ag1', branchId: undefined });
    expect(readScope(user('admin'), 'all')).toEqual({ agencyId: 'ag1', branchId: undefined });
    expect(readScope(user('admin'), 'b2')).toEqual({ agencyId: 'ag1', branchId: 'b2' });
  });

  it('staff always read their own branch, whatever they ask for', () => {
    expect(readScope(user('employee'), 'all')).toEqual({ agencyId: 'ag1', branchId: 'b-own' });
    expect(readScope(user('branch_manager'), 'b2')).toEqual({ agencyId: 'ag1', branchId: 'b-own' });
  });

  it('staff without a branch get 403 instead of the whole agency', () => {
    expect(() => readScope(user('employee', null))).toThrow(ForbiddenException);
    expect(() => writeBranch(user('branch_manager', null))).toThrow(ForbiddenException);
  });

  it('writes: admins may choose a branch; staff use their own', () => {
    expect(writeBranch(user('admin', null), 'b2')).toBe('b2');
    expect(writeBranch(user('admin', null))).toBeNull();
    expect(writeBranch(user('employee'), 'b2')).toBe('b-own');
  });

  it('scopeWhere always includes the agency', () => {
    expect(scopeWhere({ agencyId: 'ag1' })).toEqual({ agencyId: 'ag1' });
    expect(scopeWhere({ agencyId: 'ag1', branchId: 'b1' })).toEqual({ agencyId: 'ag1', branchId: 'b1' });
  });
});

describe('delete rights on business records (decision: admins only)', () => {
  // Imported here so the test fails if a controller loses its @AdminOnly.
  it('branch managers and employees cannot delete (or void an entry); admins can', async () => {
    const { BookingsController } = await import('../../bookings/bookings.controller.js');
    const { FinanceController } = await import('../../finance/finance.controller.js');
    const { CustomersController } = await import('../../customers/customers.controller.js');
    const { UmrahController } = await import('../../umrah/umrah.controller.js');
    const { rolesGuardAllows } = await import('./testing.js');
    const deletes: [new (...args: never[]) => object, string][] = [
      [BookingsController, 'remove'], [FinanceController, 'void'], [CustomersController, 'remove'],
      [UmrahController, 'remove'],
    ];
    for (const [controller, method] of deletes) {
      expect(rolesGuardAllows(controller, method, user('branch_manager'))).toBe(false);
      expect(rolesGuardAllows(controller, method, user('employee'))).toBe(false);
      expect(rolesGuardAllows(controller, method, user('admin'))).toBe(true);
    }
    // Agency details, branches, staff accounts and the audit trail are the admins' alone.
    const { SettingsController } = await import('../../settings/settings.controller.js');
    const { BranchesController } = await import('../../settings/branches.controller.js');
    const { StaffController } = await import('../../settings/staff.controller.js');
    const { ActivityController } = await import('../../activity/activity.controller.js');
    const adminOnly: [new (...args: never[]) => object, string[]][] = [
      [SettingsController, ['updateSettings']], [ActivityController, ['findPage']],
      [BranchesController, ['findAll', 'create', 'update', 'close', 'reopen', 'remove']],
      [StaffController, ['findAll', 'create', 'update', 'deactivate', 'reactivate']],
    ];
    for (const [controller, methods] of adminOnly) {
      for (const method of methods) {
        expect(rolesGuardAllows(controller, method, user('branch_manager')), method).toBe(false);
        expect(rolesGuardAllows(controller, method, user('admin')), method).toBe(true);
      }
    }
    // Booking, taking money and withdrawing a pilgrim are daily work: staff keep them.
    for (const method of ['book', 'recordPayment', 'withdraw', 'updatePilgrim']) {
      expect(rolesGuardAllows(UmrahController, method, user('employee'))).toBe(true);
    }
  });
});
