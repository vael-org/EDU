import { z } from 'zod';
import { ApplicationFieldKeySchema } from './applications';

/** Lecturer ↔ EDU team conversations. A complaint is a request in the COMPLAINT category. */
export const SupportCategorySchema = z.enum(['PAYOUT', 'COURSE_REVIEW', 'ACCOUNT', 'LEARNER_ISSUE', 'COMPLAINT', 'OTHER', 'PORTFOLIO_CHANGE']);
export type SupportCategory = z.infer<typeof SupportCategorySchema>;
export const SupportStatusSchema = z.enum(['OPEN', 'ANSWERED', 'RESOLVED']);
export type SupportStatus = z.infer<typeof SupportStatusSchema>;

export const SUPPORT_CATEGORY_LABELS: Record<SupportCategory, string> = {
  PAYOUT: 'Payout',
  COURSE_REVIEW: 'Course review',
  ACCOUNT: 'Account',
  LEARNER_ISSUE: 'Learner issue',
  COMPLAINT: 'Complaint',
  OTHER: 'Other',
  PORTFOLIO_CHANGE: 'Portfolio change',
};
/** Replies from the team are shown under this name, never an admin's own. */
export const SUPPORT_TEAM_NAME = 'EDU Support';

export const SupportMessageSchema = z.object({ body: z.string().trim().min(1).max(4000) });

export const CreateSupportTicketSchema = z
  .object({
    category: SupportCategorySchema,
    subject: z.string().trim().min(3).max(120),
    body: z.string().trim().min(1).max(4000),
    courseId: z.string().trim().min(1).max(40).optional(),
    /** Only for PORTFOLIO_CHANGE: which portfolio field to change. */
    field: ApplicationFieldKeySchema.optional(),
  })
  .refine((v) => (v.category === 'PORTFOLIO_CHANGE') === !!v.field, { message: 'A portfolio change names one field', path: ['field'] });
export type CreateSupportTicketInput = z.input<typeof CreateSupportTicketSchema>;

export const ResolveSupportSchema = z.object({ note: z.string().trim().min(3).max(1000) });

export const AdminSupportQuerySchema = z.object({
  status: SupportStatusSchema.default('OPEN'),
  category: SupportCategorySchema.optional(),
});
