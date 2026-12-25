import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { IS_PUBLIC, NEEDS, ROLES, SYSTEM_ADMIN_ONLY } from './access.decorators.js';
import { can, missingRight, type Right } from './rights.js';
import type { AuthUser } from './auth-user.js';
import { say } from '../i18n/language.js';

/** Metadata from the handler first, then from its controller. */
const read = <T>(reflector: Reflector, key: string, context: ExecutionContext) =>
  reflector.getAllAndOverride<T | undefined>(key, [context.getHandler(), context.getClass()]);

/**
 * Global sign-in check. Routes are protected by default, so a new endpoint
 * cannot be left open by forgetting a decorator; @Public() opts out.
 */
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private readonly reflector: Reflector) {
    super();
  }

  canActivate(context: ExecutionContext) {
    if (read<boolean>(this.reflector, IS_PUBLIC, context)) return true;
    return super.canActivate(context);
  }
}

/** Global role and right check, after JwtAuthGuard has put the user on the request. */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    if (read<boolean>(this.reflector, IS_PUBLIC, context)) return true;
    const user: AuthUser | undefined = context.switchToHttp().getRequest().user;

    if (read<boolean>(this.reflector, SYSTEM_ADMIN_ONLY, context) && !user?.isSystemAdmin) {
      throw new ForbiddenException(say('هذه العملية مخصصة لمدير المنصة فقط', 'Cette action est réservée à l’administrateur de la plateforme'));
    }
    const roles = read<string[]>(this.reflector, ROLES, context);
    if (roles && (!user || !roles.includes(user.role))) {
      throw new ForbiddenException(say(
        'غير مصرح لك بهذه العملية. الصلاحية لمدير الوكالة فقط.',
        'Vous n’êtes pas autorisé à effectuer cette action. Elle est réservée à l’administrateur de l’agence.',
      ));
    }
    const right = read<Right>(this.reflector, NEEDS, context);
    if (right && (!user || !can(user, right))) throw missingRight(right);
    return true;
  }
}
