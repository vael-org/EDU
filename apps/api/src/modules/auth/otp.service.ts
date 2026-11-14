import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { Locale, OtpPurpose } from '@prisma/client';
import { ErrorCode, Identifier, maskIdentifier, OtpSentResponse } from '@edu/shared';
import { AppException } from '../../common/app-exception';
import { generateOtpCode, hmacSha256, safeEqual } from '../../common/utils/crypto';
import { ENV, type Env } from '../../config/env';
import { NotificationDispatcher } from '../../infra/notifications/dispatcher.service';
import { PrismaService } from '../../infra/prisma/prisma.service';

@Injectable()
export class OtpService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly dispatcher: NotificationDispatcher,
    @Inject(ENV) private readonly env: Env,
  ) {}

  private hash(target: string, purpose: OtpPurpose, code: string) {
    return hmacSha256(this.env.OTP_SECRET, `${target}:${purpose}:${code}`);
  }

  /** Issues a new code (invalidating older ones) with a resend cooldown and a daily cap per target. */
  async send(id: Identifier, purpose: OtpPurpose, locale: Locale, ip?: string | null): Promise<OtpSentResponse> {
    const now = new Date();
    const channel = id.type === 'email' ? 'EMAIL' : 'SMS';

    const last = await this.prisma.otpCode.findFirst({
      where: { target: id.value, purpose },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    });
    const cooldownMs = this.env.OTP_RESEND_COOLDOWN_SEC * 1000;
    if (last && now.getTime() - last.createdAt.getTime() < cooldownMs) {
      const retryAfterSec = Math.ceil((cooldownMs - (now.getTime() - last.createdAt.getTime())) / 1000);
      throw new AppException(ErrorCode.OTP_COOLDOWN, HttpStatus.TOO_MANY_REQUESTS, 'Please wait before requesting another code', { retryAfterSec });
    }

    const sentToday = await this.prisma.otpCode.count({
      where: { target: id.value, createdAt: { gte: new Date(now.getTime() - 86_400_000) } },
    });
    if (sentToday >= this.env.OTP_DAILY_LIMIT) {
      throw new AppException(ErrorCode.OTP_DAILY_LIMIT, HttpStatus.TOO_MANY_REQUESTS, 'Daily code limit reached');
    }

    const code = generateOtpCode();
    await this.prisma.$transaction([
      this.prisma.otpCode.updateMany({
        where: { target: id.value, purpose, consumedAt: null, expiresAt: { gt: now } },
        data: { expiresAt: now },
      }),
      this.prisma.otpCode.create({
        data: {
          target: id.value,
          channel,
          purpose,
          codeHash: this.hash(id.value, purpose, code),
          maxAttempts: this.env.OTP_MAX_ATTEMPTS,
          expiresAt: new Date(now.getTime() + this.env.OTP_TTL_SEC * 1000),
          ip: ip ?? null,
        },
      }),
    ]);

    await this.dispatcher.sendOtp({
      channel,
      to: id.value,
      code,
      purpose,
      locale,
      ttlMinutes: Math.round(this.env.OTP_TTL_SEC / 60),
    });

    return {
      channel,
      destination: maskIdentifier(id),
      expiresInSec: this.env.OTP_TTL_SEC,
      resendAfterSec: this.env.OTP_RESEND_COOLDOWN_SEC,
    };
  }

  /** Consumes the latest code for (target, purpose). Each code works once, with limited attempts. */
  async verify(id: Identifier, purpose: OtpPurpose, code: string): Promise<void> {
    const now = new Date();
    const otp = await this.prisma.otpCode.findFirst({
      where: { target: id.value, purpose, consumedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    if (!otp || otp.expiresAt <= now) {
      throw new AppException(ErrorCode.OTP_EXPIRED, HttpStatus.BAD_REQUEST, 'Code expired or not found');
    }
    if (otp.attempts >= otp.maxAttempts) {
      throw new AppException(ErrorCode.OTP_TOO_MANY_ATTEMPTS, HttpStatus.BAD_REQUEST, 'Too many attempts; request a new code');
    }
    if (!safeEqual(this.hash(id.value, purpose, code), otp.codeHash)) {
      const updated = await this.prisma.otpCode.update({
        where: { id: otp.id },
        data: { attempts: { increment: 1 } },
        select: { attempts: true },
      });
      throw new AppException(ErrorCode.OTP_INVALID, HttpStatus.BAD_REQUEST, 'Incorrect code', {
        attemptsLeft: Math.max(0, otp.maxAttempts - updated.attempts),
      });
    }
    // Conditional update makes consumption atomic under concurrent submissions.
    const consumed = await this.prisma.otpCode.updateMany({
      where: { id: otp.id, consumedAt: null },
      data: { consumedAt: now },
    });
    if (consumed.count === 0) {
      throw new AppException(ErrorCode.OTP_EXPIRED, HttpStatus.BAD_REQUEST, 'Code already used');
    }
  }
}
