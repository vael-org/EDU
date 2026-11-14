import { z } from 'zod';
import { LocaleSchema } from '../enums';
import { IdentifierSchema, OtpCodeSchema, PasswordSchema } from './auth';

export const UpdateProfileSchema = z
  .object({
    name: z.string().trim().min(1).max(100).optional(),
    locale: LocaleSchema.optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'Nothing to update');
export type UpdateProfileInput = z.input<typeof UpdateProfileSchema>;

export const ChangePasswordSchema = z.object({
  /** Required when the account already has a password (social-only accounts can set one). */
  currentPassword: z.string().max(128).optional(),
  newPassword: PasswordSchema,
});
export type ChangePasswordInput = z.input<typeof ChangePasswordSchema>;

export const ContactChangeRequestSchema = z.object({ identifier: IdentifierSchema });
export const ContactChangeVerifySchema = z.object({ identifier: IdentifierSchema, code: OtpCodeSchema });
export type ContactChangeRequestInput = z.input<typeof ContactChangeRequestSchema>;
export type ContactChangeVerifyInput = z.input<typeof ContactChangeVerifySchema>;

export const DeleteAccountSchema = z.object({
  confirm: z.literal('DELETE'),
  /** Required when the account has a password. */
  password: z.string().max(128).optional(),
});
export type DeleteAccountInput = z.input<typeof DeleteAccountSchema>;

export const UpdateCurrentDeviceSchema = z.object({
  pushToken: z.string().max(4096).nullable().optional(),
  appVersion: z.string().max(32).optional(),
});
export type UpdateCurrentDeviceInput = z.input<typeof UpdateCurrentDeviceSchema>;

export const InstructorApplicationSchema = z.object({
  headline: z.string().trim().min(3).max(120),
  bio: z.string().trim().min(20).max(5000),
  website: z.url().max(300).optional(),
});
export type InstructorApplicationInput = z.input<typeof InstructorApplicationSchema>;
