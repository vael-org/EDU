import { $Enums } from '@prisma/client';
import { LocaleSchema, PlatformSchema, RoleSchema, UserStatusSchema, AuthProviderSchema, InstructorStatusSchema } from '@edu/shared';

/** packages/shared mirrors Prisma enums for the clients; this keeps them from drifting. */
describe('shared enums match Prisma', () => {
  it.each([
    ['Role', RoleSchema.options, $Enums.Role],
    ['UserStatus', UserStatusSchema.options, $Enums.UserStatus],
    ['Platform', PlatformSchema.options, $Enums.Platform],
    ['Locale', LocaleSchema.options, $Enums.Locale],
    ['AuthProvider', AuthProviderSchema.options, $Enums.AuthProvider],
    ['InstructorStatus', InstructorStatusSchema.options, $Enums.InstructorStatus],
  ])('%s', (_, shared, prisma) => {
    expect([...shared].sort()).toEqual(Object.values(prisma).sort());
  });
});
