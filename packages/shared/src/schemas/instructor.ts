import { z } from 'zod';
import { LocaleSchema } from '../enums';
import { CourseLevelSchema } from './catalog';

export const CreateCourseSchema = z.object({
  title: z.string().trim().min(5).max(120),
  categoryId: z.string().optional(),
  level: CourseLevelSchema.default('ALL_LEVELS'),
  language: LocaleSchema.default('EN'),
});

export const UpdateCourseSchema = z
  .object({
    title: z.string().trim().min(5).max(120),
    subtitle: z.string().trim().max(200).nullable(),
    description: z.string().trim().max(20_000),
    outcomes: z.array(z.string().trim().min(1).max(200)).max(20),
    requirements: z.array(z.string().trim().min(1).max(200)).max(20),
    level: CourseLevelSchema,
    language: LocaleSchema,
    categoryId: z.string().nullable(),
    isFree: z.boolean(),
    priceUsd: z.number().int().min(0).max(1_000_000), // cents
    priceMmk: z.number().int().min(0).max(100_000_000), // kyat
  })
  .partial();

export const SectionTitleSchema = z.object({ title: z.string().trim().min(1).max(200) });

export const CreateLessonSchema = z.object({
  sectionId: z.string(),
  title: z.string().trim().min(1).max(200),
  type: z.enum(['VIDEO', 'ARTICLE', 'QUIZ']),
});

export const UpdateLessonSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    isPreview: z.boolean(),
    articleBody: z.string().max(50_000),
    /** HLS (.m3u8) or MP4 URL. Upload + transcoding is outside the demo scope. */
    videoUrl: z.url().max(1000).nullable(),
    durationSec: z.number().int().min(0).max(86_400),
  })
  .partial();

export const ReorderCurriculumSchema = z.object({
  sections: z.array(z.object({ id: z.string(), lessonIds: z.array(z.string()) })).max(200),
});

const OptionSchema = z.object({ text: z.string().trim().min(1).max(500), isCorrect: z.boolean() });
export const QuizQuestionInputSchema = z
  .object({
    type: z.enum(['SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'TRUE_FALSE']),
    prompt: z.string().trim().min(1).max(2000),
    explanation: z.string().trim().max(2000).optional(),
    options: z.array(OptionSchema).min(2).max(6),
  })
  .superRefine((q, ctx) => {
    const correct = q.options.filter((o) => o.isCorrect).length;
    if (correct === 0) ctx.addIssue({ code: 'custom', message: 'Mark at least one correct answer', path: ['options'] });
    if (q.type !== 'MULTIPLE_CHOICE' && correct !== 1) ctx.addIssue({ code: 'custom', message: 'Exactly one answer must be correct', path: ['options'] });
    if (q.type === 'TRUE_FALSE' && q.options.length !== 2) ctx.addIssue({ code: 'custom', message: 'True/false needs exactly 2 options', path: ['options'] });
  });
export const SaveQuizSchema = z.object({
  passingScore: z.number().int().min(1).max(100),
  questions: z.array(QuizQuestionInputSchema).min(1).max(50),
});
export type SaveQuizInput = z.input<typeof SaveQuizSchema>;

export const RevenueQuerySchema = z.object({ days: z.coerce.number().int().min(7).max(365).default(30) });
