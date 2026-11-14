import { HttpStatus } from '@nestjs/common';
import type { UserStatus } from '@prisma/client';
import { ErrorCode } from '@edu/shared';
import { AppException } from '../../../common/app-exception';

export interface StatusSubject {
  status: UserStatus;
  suspendedUntil: Date | null;
}

/** Throws if the account may not authenticate. An expired suspension counts as active. */
export function assertUserCanAuthenticate(user: StatusSubject, now = new Date()): void {
  switch (user.status) {
    case 'ACTIVE':
      return;
    case 'SUSPENDED':
      if (user.suspendedUntil && user.suspendedUntil <= now) return;
      throw new AppException(ErrorCode.ACCOUNT_SUSPENDED, HttpStatus.FORBIDDEN, 'Account suspended', {
        until: user.suspendedUntil?.toISOString() ?? null,
      });
    case 'BANNED':
      throw new AppException(ErrorCode.ACCOUNT_BANNED, HttpStatus.FORBIDDEN, 'Account banned');
    case 'DELETED':
      throw AppException.unauthenticated('Account no longer exists');
  }
}
