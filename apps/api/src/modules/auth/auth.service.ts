import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { Locale, User } from '@prisma/client';
import {
  AuthResponse,
  DeviceInfo,
  ErrorCode,
  Identifier,
  OtpSentResponse,
  PublicOtpPurpose,
  SocialLoginSchema,
} from '@edu/shared';
import type { z } from 'zod';
import { AppException } from '../../common/app-exception';
import type { RequestContext } from '../../common/decorators/auth';
import { ENV, type Env } from '../../config/env';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { RedisService } from '../../infra/redis/redis.service';
import { DevicesService } from './devices.service';
import { isVerifiedFor, markVerified, whereIdentifier } from './identifier.util';
import { OtpService } from './otp.service';
import { PasswordService } from './password.service';
import { assertUserCanAuthenticate } from './policies/user-status';
import { SocialTokenVerifier } from './social-token.verifier';
import { TokenService } from './token.service';
import { UserPresenter, userWithProfile } from './user.presenter';

interface LoginTarget {
  device: DeviceInfo;
  replaceDeviceId?: string;
}

const LOGIN_FAILURE_WINDOW_SEC = 15 * 60;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly passwords: PasswordService,
    private readonly otp: OtpService,
    private readonly tokens: TokenService,
    private readonly devices: DevicesService,
    private readonly social: SocialTokenVerifier,
    private readonly presenter: UserPresenter,
    @Inject(ENV) private readonly env: Env,
  ) {}

  // ---------------------------------------------------------------- register

  /** Creates (or refreshes) an unverified account and sends a REGISTER code. */
  async register(
    input: { identifier: Identifier; password: string; name: string; locale: Locale },
    ctx: RequestContext,
  ): Promise<OtpSentResponse> {
    const id = input.identifier;
    const existing = await this.prisma.user.findUnique({ where: whereIdentifier(id) });
    if (existing && (isVerifiedFor(existing, id) || existing.status !== 'ACTIVE')) {
      throw new AppException(ErrorCode.ACCOUNT_EXISTS, HttpStatus.CONFLICT, 'An account already exists');
    }

    const passwordHash = await this.passwords.hash(input.password);
    const data = { name: input.name, passwordHash, locale: input.locale };
    // An unverified registration can be overwritten: whoever proves ownership with the code wins.
    if (existing) await this.prisma.user.update({ where: { id: existing.id }, data });
    else {
      const contact = id.type === 'email' ? { email: id.value } : { phone: id.value };
      await this.prisma.user.create({ data: { ...data, ...contact } });
    }

    return this.otp.send(id, 'REGISTER', input.locale, ctx.ip);
  }

  async verifyRegistration(
    input: { identifier: Identifier; code: string } & LoginTarget,
    ctx: RequestContext,
  ): Promise<AuthResponse> {
    const user = await this.prisma.user.findUnique({ where: whereIdentifier(input.identifier) });
    if (!user) throw new AppException(ErrorCode.OTP_EXPIRED, HttpStatus.BAD_REQUEST, 'Code expired or not found');
    await this.otp.verify(input.identifier, 'REGISTER', input.code);
    await this.prisma.user.update({ where: { id: user.id }, data: markVerified(input.identifier) });
    return this.completeLogin(user.id, input, ctx);
  }

  // ------------------------------------------------------------------- OTP

  /**
   * sendOTP / resendOTP. Responds the same whether or not an account exists,
   * so it can't be used to discover registered emails/phones.
   */
  async sendOtp(input: { identifier: Identifier; purpose: PublicOtpPurpose }, ctx: RequestContext): Promise<OtpSentResponse | null> {
    const id = input.identifier;
    const user = await this.prisma.user.findUnique({ where: whereIdentifier(id) });
    const verified = !!user && isVerifiedFor(user, id);
    const eligible =
      !!user &&
      user.status !== 'DELETED' &&
      (input.purpose === 'REGISTER' ? !verified : verified);
    if (!eligible || !user) return null;
    return this.otp.send(id, input.purpose, user.locale, ctx.ip);
  }

  // ----------------------------------------------------------------- login

  async login(input: { identifier: Identifier; password: string } & LoginTarget, ctx: RequestContext): Promise<AuthResponse> {
    const id = input.identifier;
    await this.assertNotLockedOut(id);

    const user = await this.prisma.user.findUnique({ where: whereIdentifier(id) });
    if (!user?.passwordHash) {
      await this.passwords.verifyDummy(input.password);
      await this.recordFailure(id);
      throw this.invalidCredentials();
    }
    if (!(await this.passwords.verify(user.passwordHash, input.password))) {
      await this.recordFailure(id);
      throw this.invalidCredentials();
    }
    await this.redis.del(this.failureKey(id));

    if (!isVerifiedFor(user, id)) {
      throw new AppException(ErrorCode.ACCOUNT_NOT_VERIFIED, HttpStatus.FORBIDDEN, 'Verify your account first');
    }
    assertUserCanAuthenticate(user);
    return this.completeLogin(user.id, input, ctx);
  }

  async loginWithOtp(input: { identifier: Identifier; code: string } & LoginTarget, ctx: RequestContext): Promise<AuthResponse> {
    const user = await this.prisma.user.findUnique({ where: whereIdentifier(input.identifier) });
    if (!user || !isVerifiedFor(user, input.identifier)) {
      throw new AppException(ErrorCode.OTP_EXPIRED, HttpStatus.BAD_REQUEST, 'Code expired or not found');
    }
    await this.otp.verify(input.identifier, 'LOGIN', input.code);
    assertUserCanAuthenticate(user);
    return this.completeLogin(user.id, input, ctx);
  }

  async socialLogin(input: z.output<typeof SocialLoginSchema>, ctx: RequestContext): Promise<AuthResponse> {
    const claims = await this.social.verify(input.provider, input.idToken, input.nonce);

    const identity = await this.prisma.authIdentity.findUnique({
      where: { provider_providerUserId: { provider: input.provider, providerUserId: claims.sub } },
      include: { user: true },
    });

    let user: User;
    if (identity) {
      user = identity.user;
    } else {
      const byEmail = claims.email && claims.emailVerified
        ? await this.prisma.user.findUnique({ where: { email: claims.email } })
        : null;

      if (byEmail) {
        // Link to the existing account. If that account never verified its email, whoever set
        // its password hasn't proven they own the address; drop the password (pre-hijack defence).
        user = await this.prisma.user.update({
          where: { id: byEmail.id },
          data: {
            emailVerifiedAt: byEmail.emailVerifiedAt ?? new Date(),
            ...(!byEmail.emailVerifiedAt && { passwordHash: null }),
            identities: { create: { provider: input.provider, providerUserId: claims.sub, email: claims.email } },
          },
        });
      } else {
        user = await this.prisma.user.create({
          data: {
            name: claims.name ?? input.name ?? 'Learner',
            email: claims.emailVerified ? claims.email : null,
            emailVerifiedAt: claims.emailVerified ? new Date() : null,
            locale: input.locale ?? 'EN',
            identities: { create: { provider: input.provider, providerUserId: claims.sub, email: claims.email } },
          },
        });
      }
    }

    assertUserCanAuthenticate(user);
    return this.completeLogin(user.id, input, ctx);
  }

  async refresh(refreshToken: string, ctx: RequestContext) {
    return (await this.tokens.rotate(refreshToken, ctx)).tokens;
  }

  /** Signs out this device and frees its slot. */
  async logout(deviceId: string) {
    await this.prisma.$transaction((tx) => this.devices.revokeDevice(tx, deviceId));
  }

  // -------------------------------------------------------------- password

  async forgotPassword(identifier: Identifier, ctx: RequestContext) {
    await this.sendOtp({ identifier, purpose: 'RESET_PASSWORD' }, ctx);
  }

  async resetPassword(input: { identifier: Identifier; code: string; newPassword: string }) {
    const user = await this.prisma.user.findUnique({ where: whereIdentifier(input.identifier) });
    if (!user || user.status === 'DELETED') {
      throw new AppException(ErrorCode.OTP_EXPIRED, HttpStatus.BAD_REQUEST, 'Code expired or not found');
    }
    await this.otp.verify(input.identifier, 'RESET_PASSWORD', input.code);
    const passwordHash = await this.passwords.hash(input.newPassword);
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: { passwordHash, tokenVersion: { increment: 1 }, ...markVerified(input.identifier) },
      });
      await this.devices.revokeAllForUser(tx, user.id);
    });
    await this.redis.del(this.failureKey(input.identifier));
  }

  // --------------------------------------------------------------- helpers

  /** Admits the device (2-device rule), opens a session and returns tokens + profile. */
  async completeLogin(userId: string, target: LoginTarget, ctx: RequestContext): Promise<AuthResponse> {
    return this.prisma.$transaction(async (tx) => {
      const device = await this.devices.admit(tx, userId, target.device, ctx.ip, target.replaceDeviceId);
      const user = await tx.user.update({
        where: { id: userId },
        data: { lastLoginAt: new Date() },
        include: userWithProfile,
      });
      const tokens = await this.tokens.issue(tx, user, device.id, ctx);
      return { user: this.presenter.toDto(user), tokens };
    });
  }

  private invalidCredentials() {
    return new AppException(ErrorCode.INVALID_CREDENTIALS, HttpStatus.UNAUTHORIZED, 'Incorrect credentials');
  }

  private failureKey(id: Identifier) {
    return `login-fail:${id.value}`;
  }

  /** Per-account brute-force guard on top of the per-IP rate limit. */
  private async assertNotLockedOut(id: Identifier) {
    const failures = Number(await this.redis.get(this.failureKey(id))) || 0;
    if (failures >= this.env.LOGIN_MAX_FAILURES) {
      throw new AppException(ErrorCode.RATE_LIMITED, HttpStatus.TOO_MANY_REQUESTS, 'Too many failed attempts; try again later or reset your password');
    }
  }

  private async recordFailure(id: Identifier) {
    const key = this.failureKey(id);
    const n = await this.redis.incr(key);
    if (n === 1) await this.redis.expire(key, LOGIN_FAILURE_WINDOW_SEC);
  }
}
