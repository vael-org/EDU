import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Role, User } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { AuthTokens, ErrorCode } from '@edu/shared';
import { AppException } from '../../common/app-exception';
import type { RequestContext } from '../../common/decorators/auth';
import { randomToken, sha256 } from '../../common/utils/crypto';
import { ENV, type Env } from '../../config/env';
import { PrismaService, type Tx } from '../../infra/prisma/prisma.service';
import { decideRefresh } from './policies/refresh-policy';
import { assertUserCanAuthenticate } from './policies/user-status';

export interface AccessTokenPayload {
  sub: string; // user id
  sid: string; // session id
  tv: number; // user.tokenVersion
  role: Role; // informational only; guards read the role from the DB
}

type TokenSubject = Pick<User, 'id' | 'role' | 'tokenVersion'>;

@Injectable()
export class TokenService {
  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  /** Creates a session row (opaque refresh token, stored hashed) and a short-lived JWT. */
  async issue(tx: Tx, user: TokenSubject, deviceId: string, ctx: RequestContext, familyId?: string): Promise<AuthTokens> {
    const now = Date.now();
    const refreshToken = randomToken(32);
    const refreshExpiresAt = new Date(now + this.env.REFRESH_TTL_DAYS * 86_400_000);
    const session = await tx.session.create({
      data: {
        userId: user.id,
        deviceId,
        familyId: familyId ?? randomUUID(),
        refreshTokenHash: sha256(refreshToken),
        expiresAt: refreshExpiresAt,
        ip: ctx.ip,
        userAgent: ctx.userAgent,
      },
    });
    const payload: AccessTokenPayload = { sub: user.id, sid: session.id, tv: user.tokenVersion, role: user.role };
    const accessToken = await this.jwt.signAsync(payload, {
      secret: this.env.JWT_ACCESS_SECRET,
      expiresIn: this.env.JWT_ACCESS_TTL_SEC,
      algorithm: 'HS256',
    });
    return {
      accessToken,
      accessTokenExpiresAt: new Date(now + this.env.JWT_ACCESS_TTL_SEC * 1000).toISOString(),
      refreshToken,
      refreshTokenExpiresAt: refreshExpiresAt.toISOString(),
    };
  }

  async rotate(refreshToken: string, ctx: RequestContext): Promise<{ userId: string; tokens: AuthTokens }> {
    const now = new Date();
    const s = await this.prisma.session.findUnique({
      where: { refreshTokenHash: sha256(refreshToken) },
      include: { device: { select: { revokedAt: true } }, user: true },
    });
    const decision = decideRefresh(
      s && { expiresAt: s.expiresAt, rotatedAt: s.rotatedAt, revokedAt: s.revokedAt, deviceRevokedAt: s.device.revokedAt },
      now,
      this.env.REFRESH_REUSE_GRACE_SEC,
    );

    if (decision === 'invalid' || !s) {
      throw new AppException(ErrorCode.REFRESH_TOKEN_INVALID, HttpStatus.UNAUTHORIZED, 'Refresh token is invalid');
    }
    if (decision === 'reuse_attack') {
      await this.revokeFamily(this.prisma, s.familyId);
      throw new AppException(ErrorCode.REFRESH_TOKEN_REUSED, HttpStatus.UNAUTHORIZED, 'Refresh token reuse detected; signed out');
    }
    assertUserCanAuthenticate(s.user, now);

    return this.prisma.$transaction(async (tx) => {
      // Retire every live token in this login so exactly one valid refresh token remains.
      await tx.session.updateMany({
        where: { familyId: s.familyId, rotatedAt: null, revokedAt: null },
        data: { rotatedAt: now },
      });
      await tx.device.update({ where: { id: s.deviceId }, data: { lastSeenAt: now, lastIp: ctx.ip } });
      const tokens = await this.issue(tx, s.user, s.deviceId, ctx, s.familyId);
      return { userId: s.userId, tokens };
    });
  }

  async revokeFamily(tx: Tx, familyId: string) {
    await tx.session.updateMany({ where: { familyId, revokedAt: null }, data: { revokedAt: new Date() } });
  }
}
