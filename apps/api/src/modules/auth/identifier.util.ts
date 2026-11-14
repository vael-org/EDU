import type { Prisma, User } from '@prisma/client';
import type { Identifier } from '@edu/shared';

export const whereIdentifier = (id: Identifier): Prisma.UserWhereUniqueInput =>
  id.type === 'email' ? { email: id.value } : { phone: id.value };

export const isVerifiedFor = (u: Pick<User, 'emailVerifiedAt' | 'phoneVerifiedAt'>, id: Identifier) =>
  id.type === 'email' ? !!u.emailVerifiedAt : !!u.phoneVerifiedAt;

export const markVerified = (id: Identifier, at = new Date()): Prisma.UserUpdateInput =>
  id.type === 'email' ? { emailVerifiedAt: at } : { phoneVerifiedAt: at };
