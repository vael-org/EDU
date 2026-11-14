import { z } from 'zod';
import { RoleSchema, UserStatusSchema } from '../enums';

export const PaginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const ListUsersQuerySchema = PaginationSchema.extend({
  q: z.string().trim().max(100).optional(),
  role: RoleSchema.optional(),
  status: UserStatusSchema.optional(),
});
export type ListUsersQuery = z.input<typeof ListUsersQuerySchema>;

export const ReasonSchema = z.object({ reason: z.string().trim().min(3).max(1000) });
export type ReasonInput = z.input<typeof ReasonSchema>;

export const SuspendUserSchema = ReasonSchema.extend({
  until: z.coerce.date().refine((d) => d.getTime() > Date.now(), 'Must be in the future'),
});
export type SuspendUserInput = z.input<typeof SuspendUserSchema>;

export const ChangeRoleSchema = z.object({ role: RoleSchema });
export type ChangeRoleInput = z.input<typeof ChangeRoleSchema>;

export const AppVersionQuerySchema = z.object({
  platform: z.enum(['IOS', 'ANDROID']),
  version: z.string().regex(/^\d+\.\d+\.\d+$/),
});
