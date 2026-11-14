import { CanActivate, ExecutionContext, Injectable, Logger } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Role } from '@prisma/client';
import { AppException } from '../../../common/app-exception';
import { AuthUser, IS_PUBLIC_KEY, ROLES_KEY } from '../../../common/decorators/auth';

/**
 * checkRole middleware. Fail-closed: a route with neither @Public() nor @Roles()
 * is rejected, so forgetting the decorator can never expose an endpoint.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  private readonly logger = new Logger(RolesGuard.name);
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const targets = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets)) return true;

    const roles = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES_KEY, targets);
    if (!roles) {
      this.logger.error(`${ctx.getClass().name}.${ctx.getHandler().name} has no @Roles() or @Public(); denying`);
      throw AppException.forbidden();
    }

    const user = ctx.switchToHttp().getRequest<{ user?: AuthUser }>().user;
    if (!user) throw AppException.unauthenticated();
    if (!roles.includes(user.role)) throw AppException.forbidden();
    return true;
  }
}
