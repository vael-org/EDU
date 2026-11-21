import { $Enums } from '@prisma/client';
import { LocaleSchema, PlatformSchema, RoleSchema, UserStatusSchema, AuthProviderSchema, InstructorStatusSchema } from '@edu/shared';

/**
 * packages/shared mirrors Prisma enums for the clients; this keeps them from drifting.
 * Legacy database values (kept because removing an enum value is destructive) are named here explicitly,
 * so a new value can't slip in unnoticed.
 */
describe('shared enums match Prisma', () => {
  it.each([
    ['Role', RoleSchema.options, $Enums.Role, []],
    ['UserStatus', UserStatusSchema.options, $Enums.UserStatus, []],
    ['Platform', PlatformSchema.options, $Enums.Platform, []],
    ['Locale', LocaleSchema.options, $Enums.Locale, ['MY']],
    ['AuthProvider', AuthProviderSchema.options, $Enums.AuthProvider, []],
    ['InstructorStatus', InstructorStatusSchema.options, $Enums.InstructorStatus, []],
  ] as const)('%s', (_, shared, prisma, legacy) => {
    expect([...shared].sort()).toEqual(Object.values(prisma).filter((v) => !(legacy as readonly string[]).includes(v)).sort());
  });
});
