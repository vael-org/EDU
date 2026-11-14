import { z } from 'zod';
import { LocaleSchema } from '../enums';
import { PaginationSchema } from './admin';

export const CourseLevelSchema = z.enum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'ALL_LEVELS']);
export type CourseLevel = z.infer<typeof CourseLevelSchema>;
export const CourseStatusSchema = z.enum(['DRAFT', 'PENDING_REVIEW', 'PUBLISHED', 'REJECTED', 'UNPUBLISHED', 'ARCHIVED']);
export type CourseStatus = z.infer<typeof CourseStatusSchema>;
export const CurrencySchema = z.enum(['USD', 'MMK']);
export type Currency = z.infer<typeof CurrencySchema>;
export const LessonTypeSchema = z.enum(['VIDEO', 'ARTICLE', 'QUIZ', 'ASSIGNMENT', 'RESOURCE']);
export type LessonType = z.infer<typeof LessonTypeSchema>;

export const CourseSortSchema = z.enum(['popular', 'newest', 'rating', 'price_asc', 'price_desc']);
export type CourseSort = z.infer<typeof CourseSortSchema>;

export const ListCoursesQuerySchema = PaginationSchema.extend({
  pageSize: z.coerce.number().int().min(1).max(48).default(12),
  q: z.string().trim().max(100).optional(),
  category: z.string().max(60).optional(),
  level: CourseLevelSchema.optional(),
  language: LocaleSchema.optional(),
  price: z.enum(['free', 'paid']).optional(),
  minRating: z.coerce.number().min(0).max(5).optional(),
  sort: CourseSortSchema.default('popular'),
});
export type ListCoursesQuery = z.input<typeof ListCoursesQuerySchema>;
