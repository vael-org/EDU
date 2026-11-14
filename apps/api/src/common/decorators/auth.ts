import { applyDecorators, createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import type { Role } from '@prisma/client';
import { ALL_ROLES } from '@edu/shared';

export const IS_PUBLIC_KEY = 'auth:isPublic';
export const ROLES_KEY = 'auth:roles';

/** No authentication required. An access token, if sent and valid, is still attached. */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

/**
 * Restricts a route to the given roles. Every non-public route MUST carry this
 * (directly or on its controller); RolesGuard rejects routes that don't.
 */
export const Roles = (...roles: Role[]) =>
  applyDecorators(SetMetadata(ROLES_KEY, roles), ApiBearerAuth());

/** Any signed-in user, whatever their role. */
export const Authenticated = () => Roles(...(ALL_ROLES as Role[]));

export interface AuthUser {
  id: string;
  role: Role;
  sessionId: string;
  deviceId: string;
}

export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthUser => {
  return ctx.switchToHttp().getRequest().user;
});

export interface RequestContext {
  ip: string | null;
  userAgent: string | null;
}

export const ReqContext = createParamDecorator((_: unknown, ctx: ExecutionContext): RequestContext => {
  const req = ctx.switchToHttp().getRequest();
  return { ip: req.ip ?? null, userAgent: req.headers['user-agent']?.slice(0, 500) ?? null };
});
