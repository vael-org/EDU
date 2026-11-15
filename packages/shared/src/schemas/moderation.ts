import { z } from 'zod';

export const ReportTargetSchema = z.enum(['LESSON', 'COURSE', 'REVIEW', 'LESSON_QUESTION', 'LESSON_ANSWER', 'MESSAGE', 'USER']);
export type ReportTarget = z.infer<typeof ReportTargetSchema>;

export const ReportReasonSchema = z.enum(['INAPPROPRIATE', 'COPYRIGHT', 'SPAM', 'HARASSMENT', 'MISLEADING', 'OTHER']);
export type ReportReason = z.infer<typeof ReportReasonSchema>;

export const CreateReportSchema = z
  .object({
    targetType: ReportTargetSchema,
    targetId: z.string().min(1).max(64),
    reason: ReportReasonSchema,
    details: z.string().trim().max(2000).optional(),
  })
  .refine((r) => r.reason !== 'OTHER' || (r.details?.length ?? 0) >= 10, { message: 'Please describe the problem', path: ['details'] });
export type CreateReportInput = z.input<typeof CreateReportSchema>;

export const ResolveReportSchema = z.object({
  action: z.enum(['DISMISS', 'HIDE_CONTENT', 'SUSPEND_USER', 'BAN_USER']),
  note: z.string().trim().min(3).max(1000),
  suspendDays: z.number().int().min(1).max(365).optional(),
});
export type ResolveReportInput = z.input<typeof ResolveReportSchema>;

export const StartChatSchema = z
  .object({ instructorId: z.string().optional(), learnerId: z.string().optional() })
  .refine((v) => !!v.instructorId !== !!v.learnerId, 'Give either instructorId or learnerId');
export const SendMessageSchema = z.object({ body: z.string().trim().min(1).max(2000) });
export const MessagesQuerySchema = z.object({ after: z.string().datetime().optional() });
