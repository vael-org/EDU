import { z } from 'zod';

// Keep in sync with apps/api/prisma/schema.prisma (checked by an API unit test).
export const RoleSchema = z.enum(['LEARNER', 'INSTRUCTOR', 'ADMIN']);
export type Role = z.infer<typeof RoleSchema>;
export const ALL_ROLES: readonly Role[] = RoleSchema.options;

export const UserStatusSchema = z.enum(['ACTIVE', 'SUSPENDED', 'BANNED', 'DELETED']);
export type UserStatus = z.infer<typeof UserStatusSchema>;

export const PlatformSchema = z.enum(['IOS', 'ANDROID', 'WEB']);
export type Platform = z.infer<typeof PlatformSchema>;

export const LocaleSchema = z.enum(['EN', 'NL']);
export type Locale = z.infer<typeof LocaleSchema>;

export const AuthProviderSchema = z.enum(['GOOGLE', 'APPLE']);
export type AuthProvider = z.infer<typeof AuthProviderSchema>;

/** DRAFT: being filled in · PENDING: submitted, waiting · CHANGES_REQUESTED: sent back with comments. */
export const InstructorStatusSchema = z.enum(['DRAFT', 'PENDING', 'CHANGES_REQUESTED', 'APPROVED', 'REJECTED']);
export type InstructorStatus = z.infer<typeof InstructorStatusSchema>;

/** OTP purposes a client may request directly (CHANGE_CONTACT goes through /me/contact). */
export const PublicOtpPurposeSchema = z.enum(['REGISTER', 'LOGIN', 'RESET_PASSWORD']);
export type PublicOtpPurpose = z.infer<typeof PublicOtpPurposeSchema>;
