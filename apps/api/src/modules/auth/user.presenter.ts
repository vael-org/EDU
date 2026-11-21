import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { UserDto } from '@edu/shared';
import { StorageService } from '../../infra/storage/storage.service';

export const userWithProfile = {
  instructorProfile: { select: { status: true } },
} satisfies Prisma.UserInclude;
export type UserWithProfile = Prisma.UserGetPayload<{ include: typeof userWithProfile }>;

/** The only place a User row becomes API output (never leaks hashes or token versions). */
@Injectable()
export class UserPresenter {
  constructor(private readonly storage: StorageService) {}

  toDto(u: UserWithProfile): UserDto {
    return {
      id: u.id,
      name: u.name,
      email: u.email,
      emailVerified: !!u.emailVerifiedAt,
      phone: u.phone,
      phoneVerified: !!u.phoneVerifiedAt,
      avatarUrl: this.storage.publicUrl(u.avatarKey),
      locale: u.locale === 'NL' ? 'NL' : 'EN', // legacy MY → EN
      role: u.role,
      hasPassword: !!u.passwordHash,
      instructorStatus: u.instructorProfile?.status ?? null,
      createdAt: u.createdAt.toISOString(),
    };
  }
}
