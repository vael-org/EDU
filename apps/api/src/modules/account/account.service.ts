import { HttpStatus, Injectable } from '@nestjs/common';
import type { Locale } from '@prisma/client';
import { AuthTokens, ErrorCode, Identifier, OtpSentResponse, UserDto } from '@edu/shared';
import { randomBytes } from 'node:crypto';
import { AppException } from '../../common/app-exception';
import type { AuthUser, RequestContext } from '../../common/decorators/auth';
import { isUniqueViolation, PrismaService } from '../../infra/prisma/prisma.service';
import { StorageService } from '../../infra/storage/storage.service';
import { DevicesService } from '../auth/devices.service';
import { whereIdentifier } from '../auth/identifier.util';
import { OtpService } from '../auth/otp.service';
import { PasswordService } from '../auth/password.service';
import { TokenService } from '../auth/token.service';
import { UserPresenter, userWithProfile } from '../auth/user.presenter';
import { sniffImage } from './image-sniff';

export const AVATAR_MAX_BYTES = 5 * 1024 * 1024;

@Injectable()
export class AccountService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly presenter: UserPresenter,
    private readonly passwords: PasswordService,
    private readonly otp: OtpService,
    private readonly tokens: TokenService,
    private readonly devices: DevicesService,
  ) {}

  async getProfile(userId: string): Promise<UserDto> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, include: userWithProfile });
    return this.presenter.toDto(user);
  }

  async updateProfile(userId: string, data: { name?: string; locale?: Locale }): Promise<UserDto> {
    const user = await this.prisma.user.update({ where: { id: userId }, data, include: userWithProfile });
    return this.presenter.toDto(user);
  }

  /**
   * Changes (or, for social-only accounts, sets) the password. Every other device is
   * signed out; this device gets a fresh token pair because the token version changes.
   */
  async changePassword(
    auth: AuthUser,
    input: { currentPassword?: string; newPassword: string },
    ctx: RequestContext,
  ): Promise<AuthTokens> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: auth.id } });
    if (user.passwordHash) {
      const ok = input.currentPassword && (await this.passwords.verify(user.passwordHash, input.currentPassword));
      if (!ok) throw new AppException(ErrorCode.PASSWORD_INCORRECT, HttpStatus.BAD_REQUEST, 'Current password is incorrect');
    }
    const passwordHash = await this.passwords.hash(input.newPassword);
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id: auth.id },
        data: { passwordHash, tokenVersion: { increment: 1 } },
      });
      await this.devices.revokeAllForUser(tx, auth.id, { exceptDeviceId: auth.deviceId });
      await tx.session.updateMany({ where: { deviceId: auth.deviceId, revokedAt: null }, data: { revokedAt: new Date() } });
      return this.tokens.issue(tx, updated, auth.deviceId, ctx);
    });
  }

  /** Step 1 of changing email/phone: send a code to the NEW address. */
  async requestContactChange(userId: string, id: Identifier, ctx: RequestContext): Promise<OtpSentResponse> {
    await this.assertContactFree(userId, id);
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { locale: true } });
    return this.otp.send(id, 'CHANGE_CONTACT', user.locale, ctx.ip);
  }

  async verifyContactChange(userId: string, id: Identifier, code: string): Promise<UserDto> {
    await this.assertContactFree(userId, id);
    await this.otp.verify(id, 'CHANGE_CONTACT', code);
    const now = new Date();
    const data = id.type === 'email' ? { email: id.value, emailVerifiedAt: now } : { phone: id.value, phoneVerifiedAt: now };
    try {
      const user = await this.prisma.user.update({ where: { id: userId }, data, include: userWithProfile });
      return this.presenter.toDto(user);
    } catch (e) {
      if (isUniqueViolation(e)) throw this.contactInUse();
      throw e;
    }
  }

  async uploadAvatar(userId: string, file: Express.Multer.File | undefined): Promise<UserDto> {
    if (!file?.buffer?.length) throw new AppException(ErrorCode.INVALID_FILE, HttpStatus.BAD_REQUEST, 'No file uploaded');
    if (file.size > AVATAR_MAX_BYTES) throw new AppException(ErrorCode.INVALID_FILE, HttpStatus.BAD_REQUEST, 'Image must be 5 MB or smaller');
    const kind = sniffImage(file.buffer);
    if (!kind) throw new AppException(ErrorCode.INVALID_FILE, HttpStatus.BAD_REQUEST, 'Use a JPEG, PNG or WebP image');

    // Random, unguessable key per upload so CDN caches never serve a stale avatar.
    const key = `avatars/${userId}/${randomBytes(12).toString('hex')}.${kind.ext}`;
    await this.storage.putObject(key, file.buffer, kind.mime, 'public, max-age=31536000, immutable');

    const before = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { avatarKey: true } });
    const user = await this.prisma.user.update({ where: { id: userId }, data: { avatarKey: key }, include: userWithProfile });
    if (before.avatarKey) await this.storage.deleteObject(before.avatarKey);
    return this.presenter.toDto(user);
  }

  /**
   * Account deletion (App Store requirement). Personal data is erased and the account can
   * never sign in again; orders, invoices and issued certificates stay for accounting and
   * certificate verification, attached to an anonymous "Deleted user".
   */
  async deleteAccount(userId: string, password?: string): Promise<void> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (user.passwordHash && !(password && (await this.passwords.verify(user.passwordHash, password)))) {
      throw new AppException(ErrorCode.PASSWORD_INCORRECT, HttpStatus.BAD_REQUEST, 'Password is incorrect');
    }

    await this.prisma.$transaction(async (tx) => {
      await this.devices.revokeAllForUser(tx, userId);
      await tx.authIdentity.deleteMany({ where: { userId } });
      await tx.wishlistItem.deleteMany({ where: { userId } });
      await tx.cartItem.deleteMany({ where: { userId } });
      await tx.note.deleteMany({ where: { userId } });
      await tx.bookmark.deleteMany({ where: { userId } });
      await tx.notification.deleteMany({ where: { userId } });
      await tx.user.update({
        where: { id: userId },
        data: {
          status: 'DELETED',
          deletedAt: new Date(),
          name: 'Deleted user',
          email: null,
          emailVerifiedAt: null,
          phone: null,
          phoneVerifiedAt: null,
          passwordHash: null,
          avatarKey: null,
          tokenVersion: { increment: 1 },
        },
      });
    });
    if (user.avatarKey) await this.storage.deleteObject(user.avatarKey);
    // TODO(phase 7): revoke the Sign in with Apple token via Apple's REST API.
  }

  async applyAsInstructor(userId: string, input: { headline: string; bio: string; website?: string }): Promise<UserDto> {
    const existing = await this.prisma.instructorProfile.findUnique({ where: { userId } });
    if (existing && existing.status !== 'REJECTED') {
      throw new AppException(ErrorCode.INSTRUCTOR_APPLICATION_EXISTS, HttpStatus.CONFLICT, `Application already ${existing.status.toLowerCase()}`);
    }
    const data = { headline: input.headline, bio: input.bio, website: input.website ?? null, status: 'PENDING' as const, rejectionReason: null, reviewedAt: null };
    await this.prisma.instructorProfile.upsert({ where: { userId }, update: data, create: { userId, ...data } });
    return this.getProfile(userId);
  }

  private async assertContactFree(userId: string, id: Identifier) {
    const owner = await this.prisma.user.findUnique({ where: whereIdentifier(id), select: { id: true } });
    if (owner && owner.id !== userId) throw this.contactInUse();
  }

  private contactInUse() {
    return new AppException(ErrorCode.CONTACT_IN_USE, HttpStatus.CONFLICT, 'That email or phone is already in use');
  }
}
