import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from './guards.js';
import type { AuthUser } from './auth-user.js';

/** Test helper: whether RolesGuard lets `user` call `controller.prototype[method]`. */
export function rolesGuardAllows(controller: new (...args: never[]) => object, method: string, user?: Partial<AuthUser>) {
  const context = {
    getHandler: () => (controller.prototype as Record<string, unknown>)[method],
    getClass: () => controller,
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as unknown as ExecutionContext;
  try {
    return new RolesGuard(new Reflector()).canActivate(context);
  } catch {
    return false;
  }
}
