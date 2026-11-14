import { z } from 'zod';

export const SaveProgressSchema = z.object({
  positionSec: z.number().int().min(0).max(86_400),
  durationSec: z.number().int().min(0).max(86_400).optional(),
});
export const SubmitQuizSchema = z.object({
  /** questionId → selected option ids */
  answers: z.record(z.string(), z.array(z.string()).max(10)),
});
export type SubmitQuizInput = z.input<typeof SubmitQuizSchema>;

export const ReviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  body: z.string().trim().max(3000).optional(),
});
export const AskQuestionSchema = z.object({
  title: z.string().trim().min(3).max(200),
  body: z.string().trim().min(3).max(5000),
});
export const AnswerQuestionSchema = z.object({ body: z.string().trim().min(1).max(5000) });
