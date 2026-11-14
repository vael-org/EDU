import type { CourseCardDto } from '@edu/shared';

export interface StudioStats {
  totals: { students: number; courses: number; published: number; avgRating: number; lifetimeEarningsUsd: number; availableUsd: number; pendingUsd: number; newStudents30d: number };
  series: { date: string; enrollments: number; earningsUsd: number }[];
  courses: { id: string; title: string; slug: string; status: string; students: number; rating: number; ratingCount: number; earningsUsd: number; avgProgress: number; completions: number }[];
}

export type StudioCourse = CourseCardDto & { rejectionReason: string | null; updatedAt: string };

export interface EditorLesson {
  id: string;
  title: string;
  type: 'VIDEO' | 'ARTICLE' | 'QUIZ';
  isPreview: boolean;
  durationSec: number;
  articleBody: string | null;
  videoUrl: string | null;
  quiz: { passingScore: number; questions: { type: 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE' | 'TRUE_FALSE'; prompt: string; explanation?: string; options: { text: string; isCorrect: boolean }[] }[] } | null;
}

export interface EditorCourse extends CourseCardDto {
  categoryId: string | null;
  description: string;
  outcomes: string[];
  requirements: string[];
  rejectionReason: string | null;
  submittedAt: string | null;
  sections: { id: string; title: string; lessons: EditorLesson[] }[];
}
