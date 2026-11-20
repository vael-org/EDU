import type { Locale } from './enums';
import type { CourseLevel, CourseStatus, Currency, LessonType } from './schemas/catalog';

export interface PersonDto {
  id: string;
  name: string;
  avatarUrl: string | null;
}

export interface CategoryDto {
  id: string;
  slug: string;
  nameEn: string;
  nameNl: string;
  icon: string | null;
  courseCount: number;
}

export interface CourseCardDto {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  thumbnailUrl: string | null;
  level: CourseLevel;
  language: Locale;
  status: CourseStatus;
  isFree: boolean;
  priceEur: number; // cents
  ratingAvg: number;
  ratingCount: number;
  enrollmentCount: number;
  lessonCount: number;
  totalDurationSec: number;
  category: { slug: string; nameEn: string; nameNl: string; icon: string | null } | null;
  instructor: PersonDto;
  publishedAt: string | null;
}

export interface SyllabusLessonDto {
  id: string;
  title: string;
  type: LessonType;
  durationSec: number;
  isPreview: boolean;
}

export interface CourseDetailDto extends CourseCardDto {
  description: string;
  outcomes: string[];
  requirements: string[];
  updatedAt: string;
  previewLessonId: string | null;
  instructorProfile: { headline: string | null; bio: string | null; courseCount: number; studentCount: number };
  sections: { id: string; title: string; lessons: SyllabusLessonDto[] }[];
  ratingBreakdown: Record<'1' | '2' | '3' | '4' | '5', number>;
  viewer: { enrolled: boolean; inCart: boolean; isOwner: boolean; myReview: { rating: number; body: string | null } | null };
}

export interface ReviewDto {
  id: string;
  rating: number;
  body: string | null;
  createdAt: string;
  user: PersonDto;
}

export interface CartDto {
  items: CourseCardDto[];
  totals: { eur: number };
}

export interface CheckoutResultDto {
  orderId: string;
  paymentId: string | null;
  status: string;
  next: 'pay' | 'done';
}

export interface OrderDto {
  id: string;
  status: string;
  /** EUR. Orders from an earlier market may carry a legacy currency (USD, MMK). */
  currency: Currency | 'USD' | 'MMK';
  subtotal: number;
  discount: number;
  total: number;
  invoiceNumber: string | null;
  paidAt: string | null;
  createdAt: string;
  items: { courseId: string; slug: string; title: string; price: number }[];
  payment: { id: string; provider: string; status: string } | null;
  buyer: { name: string; email: string | null; phone: string | null };
}

export interface MyCourseDto {
  course: CourseCardDto;
  progressPercent: number;
  lastLessonId: string | null;
  completedAt: string | null;
  enrolledAt: string;
  certificateSerial: string | null;
}

export interface CurriculumLessonDto extends SyllabusLessonDto {
  completed: boolean;
  locked: boolean;
}

export interface CurriculumDto {
  course: { id: string; slug: string; title: string; isFree: boolean; instructor: PersonDto };
  access: 'enrolled' | 'owner' | 'admin' | 'preview';
  progressPercent: number;
  lastLessonId: string | null;
  certificateSerial: string | null;
  sections: { id: string; title: string; lessons: CurriculumLessonDto[] }[];
}

export interface QuizQuestionDto {
  id: string;
  type: 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE' | 'TRUE_FALSE';
  prompt: string;
  options: { id: string; text: string }[];
}

export interface LessonDto {
  id: string;
  title: string;
  type: LessonType;
  durationSec: number;
  courseId: string;
  courseSlug: string;
  sectionTitle: string;
  articleBody: string | null;
  video: { url: string; subtitles: { language: string; label: string; url: string }[] } | null;
  quiz: {
    id: string;
    passingScore: number;
    questions: QuizQuestionDto[];
    bestAttempt: { score: number; passed: boolean } | null;
    attemptCount: number;
  } | null;
  progress: { positionSec: number; completed: boolean };
  prevLessonId: string | null;
  nextLessonId: string | null;
}

export interface CompletionDto {
  progressPercent: number;
  courseCompleted: boolean;
  certificateSerial: string | null;
}

export interface QuizResultDto extends CompletionDto {
  attemptId: string;
  score: number;
  passed: boolean;
  passingScore: number;
  questions: { id: string; correct: boolean; selectedOptionIds: string[]; correctOptionIds: string[]; explanation: string | null }[];
}

export interface CertificateDto {
  serial: string;
  learnerName: string;
  courseTitle: string;
  courseSlug: string;
  instructorName: string;
  issuedAt: string;
  valid: boolean;
  qrSvg: string;
  verifyUrl: string;
}

export interface QuestionDto {
  id: string;
  title: string;
  body: string;
  isResolved: boolean;
  createdAt: string;
  user: PersonDto;
  answers: { id: string; body: string; isInstructor: boolean; createdAt: string; user: PersonDto }[];
}

export interface NotificationDto {
  id: string;
  type: string;
  title: string;
  body: string;
  data: Record<string, unknown> | null;
  readAt: string | null;
  createdAt: string;
}
