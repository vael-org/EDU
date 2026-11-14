import { HttpStatus, Injectable } from '@nestjs/common';
import { ErrorCode, QuestionDto, ReviewDto } from '@edu/shared';
import { AppException } from '../../common/app-exception';
import type { AuthUser } from '../../common/decorators/auth';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { CoursePresenter } from '../catalog/course.presenter';
import { LearningService } from '../learning/learning.service';
import { InAppNotifications } from '../notifications/notifications.service';

const person = { select: { id: true, name: true, avatarKey: true } };

@Injectable()
export class EngagementService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly learning: LearningService,
    private readonly presenter: CoursePresenter,
    private readonly notifications: InAppNotifications,
  ) {}

  /** rateCourse + writeReview: one review per learner, editable; course rating recalculated. */
  async upsertReview(user: AuthUser, courseId: string, input: { rating: number; body?: string }): Promise<ReviewDto> {
    if ((await this.learning.access(user, courseId)) !== 'enrolled') {
      throw new AppException(ErrorCode.NOT_ENROLLED, HttpStatus.FORBIDDEN, 'Only enrolled learners can review');
    }
    const review = await this.prisma.$transaction(async (tx) => {
      const r = await tx.review.upsert({
        where: { userId_courseId: { userId: user.id, courseId } },
        update: { rating: input.rating, body: input.body ?? null },
        create: { userId: user.id, courseId, rating: input.rating, body: input.body ?? null },
        include: { user: person },
      });
      const agg = await tx.review.aggregate({ where: { courseId, status: 'VISIBLE' }, _avg: { rating: true }, _count: true });
      await tx.course.update({ where: { id: courseId }, data: { ratingAvg: agg._avg.rating ?? 0, ratingCount: agg._count } });
      return r;
    });
    return { id: review.id, rating: review.rating, body: review.body, createdAt: review.createdAt.toISOString(), user: this.presenter.person(review.user) };
  }

  async questions(user: AuthUser, lessonId: string): Promise<QuestionDto[]> {
    await this.requireAccess(user, lessonId);
    const rows = await this.prisma.lessonQuestion.findMany({
      where: { lessonId, status: 'VISIBLE' },
      orderBy: { createdAt: 'desc' },
      include: { user: person, answers: { where: { status: 'VISIBLE' }, orderBy: { createdAt: 'asc' }, include: { user: person } } },
    });
    return rows.map((q) => ({
      id: q.id,
      title: q.title,
      body: q.body,
      isResolved: q.isResolved,
      createdAt: q.createdAt.toISOString(),
      user: this.presenter.person(q.user),
      answers: q.answers.map((a) => ({ id: a.id, body: a.body, isInstructor: a.isInstructor, createdAt: a.createdAt.toISOString(), user: this.presenter.person(a.user) })),
    }));
  }

  async ask(user: AuthUser, lessonId: string, input: { title: string; body: string }) {
    const { course, lesson } = await this.requireAccess(user, lessonId);
    await this.prisma.lessonQuestion.create({ data: { lessonId, userId: user.id, title: input.title, body: input.body } });
    if (course.instructorId !== user.id) {
      await this.notifications.notify(course.instructorId, 'QA_REPLY', 'New question', `“${input.title}” on ${lesson.title}`, { courseSlug: course.slug, lessonId });
    }
    return this.questions(user, lessonId);
  }

  async answer(user: AuthUser, questionId: string, body: string) {
    const q = await this.prisma.lessonQuestion.findUnique({ where: { id: questionId } });
    if (!q) throw AppException.notFound('Question');
    const { course } = await this.requireAccess(user, q.lessonId);
    const isInstructor = course.instructorId === user.id;
    await this.prisma.$transaction([
      this.prisma.lessonAnswer.create({ data: { questionId, userId: user.id, body, isInstructor } }),
      ...(isInstructor ? [this.prisma.lessonQuestion.update({ where: { id: questionId }, data: { isResolved: true } })] : []),
    ]);
    if (q.userId !== user.id) {
      await this.notifications.notify(q.userId, 'QA_REPLY', isInstructor ? 'Your instructor replied' : 'New reply', `Re: ${q.title}`, { courseSlug: course.slug, lessonId: q.lessonId });
    }
    return this.questions(user, q.lessonId);
  }

  private async requireAccess(user: AuthUser, lessonId: string) {
    const lesson = await this.prisma.lesson.findUnique({
      where: { id: lessonId },
      include: { section: { include: { course: { select: { id: true, slug: true, instructorId: true } } } } },
    });
    if (!lesson) throw AppException.notFound('Lesson');
    if (!(await this.learning.access(user, lesson.section.course.id))) {
      throw new AppException(ErrorCode.NOT_ENROLLED, HttpStatus.FORBIDDEN, 'Enroll to join the discussion');
    }
    return { lesson, course: lesson.section.course };
  }
}
