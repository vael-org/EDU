import { CanActivate, ExecutionContext, Inject, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { AppException } from '../../../common/app-exception';
import { AuthUser, IS_PUBLIC_KEY } from '../../../common/decorators/auth';
import { ENV, type Env } from '../../../config/env';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { assertUserCanAuthenticate } from '../policies/user-status';
import type { AccessTokenPayload } from '../token.service';

/**
 * Verifies the bearer token and re-checks the session against the database, so that
 * bans, role changes, logouts and device sign-outs take effect immediately rather than
 * when the 15-minute access token expires. One indexed lookup per request.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [ctx.getHandler(), ctx.getClass()]);
    const req = ctx.switchToHttp().getRequest<Request & { user?: AuthUser }>();
    const header = req.headers.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7) : undefined;

    if (!token) {
      if (isPublic) return true;
      throw AppException.unauthenticated();
    }

    try {
      req.user = await this.authenticate(token);
    } catch (e) {
      if (isPublic) return true; // a stale token shouldn't break public pages
      throw e;
    }
    return true;
  }

  private async authenticate(token: string): Promise<AuthUser> {
    let payload: AccessTokenPayload;
    try {
      payload = await this.jwt.verifyAsync<AccessTokenPayload>(token, {
        secret: this.env.JWT_ACCESS_SECRET,
        algorithms: ['HS256'],
      });
    } catch {
      throw AppException.unauthenticated('Invalid or expired access token');
    }

    const session = await this.prisma.session.findUnique({
      where: { id: payload.sid },
      select: {
        revokedAt: true,
        deviceId: true,
        device: { select: { revokedAt: true } },
        user: { select: { id: true, role: true, status: true, suspendedUntil: true, tokenVersion: true } },
      },
    });
    if (!session || session.revokedAt || session.device.revokedAt || session.user.id !== payload.sub) {
      throw AppException.unauthenticated('Session has ended');
    }
    if (session.user.tokenVersion !== payload.tv) {
      throw AppException.unauthenticated('Session has ended');
    }
    assertUserCanAuthenticate(session.user);

    // role comes from the DB, not the token, so role changes apply immediately
    return { id: session.user.id, role: session.user.role, sessionId: payload.sid, deviceId: session.deviceId };
  }
}
