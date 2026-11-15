import { HttpStatus, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { randomBytes } from 'node:crypto';
import {
  CreateCourseSchema,
  CreateLessonSchema,
  ErrorCode,
  ReorderCurriculumSchema,
  SaveQuizSchema,
  UpdateCourseSchema,
  UpdateLessonSchema,
} from '@edu/shared';
import type { z } from 'zod';
import { AppException } from '../../common/app-exception';
import type { AuthUser } from '../../common/decorators/auth';
import { PrismaService, type Tx } from '../../infra/prisma/prisma.service';
import { StorageService } from '../../infra/storage/storage.service';
import { sniffImage } from '../account/image-sniff';
import { courseCardInclude, CoursePresenter, MediaUrls } from '../catalog/course.presenter';
import { toUsdCents } from '../commerce/pricing';

const LOCKED_STATUSES = ['PENDING_REVIEW'] as const;

export function slugify(title: string) {
  const base = title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/[\s_-]+/g, '-')
    .slice(0, 60)
    .replace(/^-|-$/g, '');
  return `${base || 'course'}-${randomBytes(3).toString('hex')}`;
}

@Injectable()
export class InstructorService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly presenter: CoursePresenter,
    private readonly media: MediaUrls,
    private readonly storage: StorageService,
  ) {}

  // ---------------------------------------------------------------- courses

  async list(user: AuthUser) {
    const courses = await this.prisma.course.findMany({
      where: { instructorId: user.id, deletedAt: null },
      include: courseCardInclude,
      orderBy: { updatedAt: 'desc' },
    });
    return courses.map((c) => ({ ...this.presenter.card(c), rejectionReason: c.rejectionReason, updatedAt: c.updatedAt.toISOString() }));
  }

  async create(user: AuthUser, input: z.output<typeof CreateCourseSchema>) {
    const course = await this.prisma.course.create({
      data: {
        instructorId: user.id,
        title: input.title,
        slug: slugify(input.title),
        description: '',
        categoryId: input.categoryId ?? null,
        level: input.level,
        language: input.language,
        sections: { create: { title: 'Introduction', position: 0 } },
      },
    });
    return this.editor(user, course.id);
  }

  /** Everything the course builder needs, including quiz answers (owner only). */
  async editor(user: AuthUser, courseId: string) {
    await this.owned(user, courseId);
    const c = await this.prisma.course.findUniqueOrThrow({
      where: { id: courseId },
      include: {
        ...courseCardInclude,
        sections: {
          orderBy: { position: 'asc' },
          include: {
            lessons: {
              orderBy: { position: 'asc' },
              include: {
                video: { select: { hlsMasterKey: true } },
                quiz: { include: { questions: { orderBy: { position: 'asc' }, include: { options: { orderBy: { position: 'asc' } } } } } },
              },
            },
          },
        },
      },
    });
    return {
      ...this.presenter.card(c),
      categoryId: c.categoryId,
      description: c.description,
      outcomes: c.outcomes,
      requirements: c.requirements,
      rejectionReason: c.rejectionReason,
      submittedAt: c.submittedAt?.toISOString() ?? null,
      sections: c.sections.map((s) => ({
        id: s.id,
        title: s.title,
        lessons: s.lessons.map((l) => ({
          id: l.id,
          title: l.title,
          type: l.type,
          isPreview: l.isPreview,
          durationSec: l.durationSec,
          articleBody: l.articleBody,
          videoUrl: this.media.url(l.video?.hlsMasterKey),
          quiz: l.quiz && {
            passingScore: l.quiz.passingScore,
            questions: l.quiz.questions.map((q) => ({
              type: q.type,
              prompt: q.prompt,
              explanation: q.explanation ?? undefined,
              options: q.options.map((o) => ({ text: o.text, isCorrect: o.isCorrect })),
            })),
          },
        })),
      })),
    };
  }

  async update(user: AuthUser, courseId: string, input: z.output<typeof UpdateCourseSchema>) {
    await this.editable(user, courseId);
    await this.prisma.course.update({ where: { id: courseId }, data: input });
    return this.editor(user, courseId);
  }

  async remove(user: AuthUser, courseId: string) {
    const c = await this.owned(user, courseId);
    if (c.enrollmentCount > 0) throw new AppException(ErrorCode.CONFLICT, HttpStatus.CONFLICT, 'Courses with students cannot be deleted; unpublish instead');
    await this.prisma.course.update({ where: { id: courseId }, data: { deletedAt: new Date(), status: 'ARCHIVED' } });
  }

  async uploadThumbnail(user: AuthUser, courseId: string, file?: Express.Multer.File) {
    const c = await this.editable(user, courseId);
    const kind = file?.buffer && sniffImage(file.buffer);
    if (!file || !kind) throw new AppException(ErrorCode.INVALID_FILE, HttpStatus.BAD_REQUEST, 'Use a JPEG, PNG or WebP image');
    const key = `thumbnails/${courseId}/${randomBytes(10).toString('hex')}.${kind.ext}`;
    await this.storage.putObject(key, file.buffer, kind.mime, 'public, max-age=31536000, immutable');
    await this.prisma.course.update({ where: { id: courseId }, data: { thumbnailKey: key } });
    if (c.thumbnailKey && !/^https?:/.test(c.thumbnailKey)) await this.storage.deleteObject(c.thumbnailKey);
    return this.editor(user, courseId);
  }

  /** submitForReview: checks the course is complete enough for a reviewer. */
  async submit(user: AuthUser, courseId: string) {
    const c = await this.editable(user, courseId);
    if (!['DRAFT', 'REJECTED', 'UNPUBLISHED'].includes(c.status)) {
      throw new AppException(ErrorCode.CONFLICT, HttpStatus.CONFLICT, `A ${c.status.toLowerCase()} course can't be submitted`);
    }
    const lessons = await this.prisma.lesson.findMany({
      where: { section: { courseId } },
      include: { quiz: { select: { _count: { select: { questions: true } } } } },
    });
    const problems: string[] = [];
    if (c.description.trim().length < 50) problems.push('Write a course description of at least 50 characters');
    if (!c.categoryId) problems.push('Choose a category');
    if (!c.isFree && (c.priceUsd <= 0 || c.priceMmk <= 0)) problems.push('Set a price in USD and MMK, or make the course free');
    if (lessons.length === 0) problems.push('Add at least one lesson');
    for (const l of lessons) {
      if (l.type === 'VIDEO' && !l.videoId) problems.push(`Add a video to “${l.title}”`);
      if (l.type === 'QUIZ' && !l.quiz?._count.questions) problems.push(`Add questions to the quiz “${l.title}”`);
      if (l.type === 'ARTICLE' && !l.articleBody?.trim()) problems.push(`Write the article “${l.title}”`);
    }
    if (problems.length) {
      throw new AppException(ErrorCode.COURSE_NOT_READY, HttpStatus.BAD_REQUEST, 'The course is not ready for review', { problems });
    }
    await this.prisma.course.update({ where: { id: courseId }, data: { status: 'PENDING_REVIEW', submittedAt: new Date(), rejectionReason: null } });
    return this.editor(user, courseId);
  }

  // ------------------------------------------------------------- curriculum

  async addSection(user: AuthUser, courseId: string, title: string) {
    await this.editable(user, courseId);
    const count = await this.prisma.section.count({ where: { courseId } });
    await this.prisma.section.create({ data: { courseId, title, position: count } });
    return this.editor(user, courseId);
  }

  async renameSection(user: AuthUser, sectionId: string, title: string) {
    const s = await this.prisma.section.findUnique({ where: { id: sectionId } });
    if (!s) throw AppException.notFound('Section');
    await this.editable(user, s.courseId);
    await this.prisma.section.update({ where: { id: sectionId }, data: { title } });
    return this.editor(user, s.courseId);
  }

  async deleteSection(user: AuthUser, sectionId: string) {
    const s = await this.prisma.section.findUnique({ where: { id: sectionId } });
    if (!s) throw AppException.notFound('Section');
    await this.editable(user, s.courseId);
    await this.prisma.$transaction(async (tx) => {
      await tx.section.delete({ where: { id: sectionId } });
      await this.refreshStats(tx, s.courseId);
    });
    return this.editor(user, s.courseId);
  }

  async addLesson(user: AuthUser, input: z.output<typeof CreateLessonSchema>) {
    const s = await this.prisma.section.findUnique({ where: { id: input.sectionId } });
    if (!s) throw AppException.notFound('Section');
    await this.editable(user, s.courseId);
    await this.prisma.$transaction(async (tx) => {
      const position = await tx.lesson.count({ where: { sectionId: s.id } });
      await tx.lesson.create({
        data: {
          sectionId: s.id,
          title: input.title,
          type: input.type,
          position,
          ...(input.type === 'QUIZ' && { quiz: { create: { passingScore: 70 } } }),
        },
      });
      await this.refreshStats(tx, s.courseId);
    });
    return this.editor(user, s.courseId);
  }

  async updateLesson(user: AuthUser, lessonId: string, input: z.output<typeof UpdateLessonSchema>) {
    const { courseId } = await this.lessonCourse(user, lessonId);
    const { videoUrl, ...rest } = input;
    await this.prisma.$transaction(async (tx) => {
      const data: Prisma.LessonUpdateInput = { ...rest };
      if (videoUrl !== undefined) {
        if (videoUrl === null) data.video = { disconnect: true };
        else {
          const asset = await tx.videoAsset.create({
            data: { uploaderId: user.id, sourceKey: videoUrl, hlsMasterKey: videoUrl, status: 'READY', durationSec: rest.durationSec ?? null },
          });
          data.video = { connect: { id: asset.id } };
        }
      }
      await tx.lesson.update({ where: { id: lessonId }, data });
      await this.refreshStats(tx, courseId);
    });
    return this.editor(user, courseId);
  }

  async deleteLesson(user: AuthUser, lessonId: string) {
    const { courseId } = await this.lessonCourse(user, lessonId);
    await this.prisma.$transaction(async (tx) => {
      await tx.lesson.delete({ where: { id: lessonId } });
      await this.refreshStats(tx, courseId);
    });
    return this.editor(user, courseId);
  }

  /** Drag-and-drop result for the whole curriculum (lessons may move between sections). */
  async reorder(user: AuthUser, courseId: string, input: z.output<typeof ReorderCurriculumSchema>) {
    await this.editable(user, courseId);
    const sections = await this.prisma.section.findMany({ where: { courseId }, include: { lessons: { select: { id: true } } } });
    const sectionIds = new Set(sections.map((s) => s.id));
    const lessonIds = new Set(sections.flatMap((s) => s.lessons.map((l) => l.id)));
    const sentLessons = input.sections.flatMap((s) => s.lessonIds);
    const valid =
      input.sections.length === sectionIds.size &&
      input.sections.every((s) => sectionIds.has(s.id)) &&
      sentLessons.length === lessonIds.size &&
      sentLessons.every((id) => lessonIds.has(id));
    if (!valid) throw new AppException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST, 'Order must list every section and lesson of this course exactly once');

    await this.prisma.$transaction([
      ...input.sections.map((s, i) => this.prisma.section.update({ where: { id: s.id }, data: { position: i } })),
      ...input.sections.flatMap((s) =>
        s.lessonIds.map((id, i) => this.prisma.lesson.update({ where: { id }, data: { sectionId: s.id, position: i } })),
      ),
    ]);
    return this.editor(user, courseId);
  }

  /** Quiz builder: replaces the quiz's questions. */
  async saveQuiz(user: AuthUser, lessonId: string, input: z.output<typeof SaveQuizSchema>) {
    const { courseId, lesson } = await this.lessonCourse(user, lessonId);
    if (lesson.type !== 'QUIZ') throw new AppException(ErrorCode.BAD_REQUEST, HttpStatus.BAD_REQUEST, 'Not a quiz lesson');
    await this.prisma.$transaction(async (tx) => {
      const quiz = await tx.quiz.upsert({
        where: { lessonId },
        update: { passingScore: input.passingScore },
        create: { lessonId, passingScore: input.passingScore },
      });
      await tx.quizQuestion.deleteMany({ where: { quizId: quiz.id } });
      for (const [i, q] of input.questions.entries()) {
        await tx.quizQuestion.create({
          data: {
            quizId: quiz.id,
            type: q.type,
            prompt: q.prompt,
            explanation: q.explanation,
            position: i,
            options: { create: q.options.map((o, j) => ({ text: o.text, isCorrect: o.isCorrect, position: j })) },
          },
        });
      }
    });
    return this.editor(user, courseId);
  }

  // -------------------------------------------------------------- analytics

  async stats(user: AuthUser) {
    const since = new Date(Date.now() - 30 * 86_400_000);
    const fx = await this.usdToMmk();
    const [courses, earnings, recent] = await Promise.all([
      this.prisma.course.findMany({
        where: { instructorId: user.id, deletedAt: null },
        select: { id: true, title: true, slug: true, status: true, enrollmentCount: true, ratingAvg: true, ratingCount: true, enrollments: { select: { progressPercent: true, completedAt: true } } },
      }),
      this.prisma.instructorEarning.findMany({
        where: { instructorId: user.id, status: { not: 'REVERSED' } },
        select: { amount: true, currency: true, status: true, createdAt: true, orderItem: { select: { courseId: true } } },
      }),
      this.prisma.enrollment.findMany({
        where: { course: { instructorId: user.id }, enrolledAt: { gte: since } },
        select: { enrolledAt: true },
      }),
    ]);

    const revenueByCourse = new Map<string, number>();
    let lifetime = 0;
    let available = 0;
    let pending = 0;
    const revenueSeries = new Map<string, number>();
    for (const e of earnings) {
      const usd = toUsdCents(e.amount, e.currency, fx);
      lifetime += usd;
      if (e.status === 'PENDING') pending += usd;
      if (e.status === 'AVAILABLE') available += usd;
      revenueByCourse.set(e.orderItem.courseId, (revenueByCourse.get(e.orderItem.courseId) ?? 0) + usd);
      if (e.createdAt >= since) {
        const day = e.createdAt.toISOString().slice(0, 10);
        revenueSeries.set(day, (revenueSeries.get(day) ?? 0) + usd);
      }
    }
    const enrollSeries = new Map<string, number>();
    for (const r of recent) {
      const day = r.enrolledAt.toISOString().slice(0, 10);
      enrollSeries.set(day, (enrollSeries.get(day) ?? 0) + 1);
    }
    const days = Array.from({ length: 30 }, (_, i) => new Date(Date.now() - (29 - i) * 86_400_000).toISOString().slice(0, 10));
    const rated = courses.filter((c) => c.ratingCount > 0);

    return {
      totals: {
        students: courses.reduce((s, c) => s + c.enrollmentCount, 0),
        courses: courses.length,
        published: courses.filter((c) => c.status === 'PUBLISHED').length,
        avgRating: rated.length ? rated.reduce((s, c) => s + Number(c.ratingAvg) * c.ratingCount, 0) / rated.reduce((s, c) => s + c.ratingCount, 0) : 0,
        lifetimeEarningsUsd: lifetime,
        availableUsd: available,
        pendingUsd: pending,
        newStudents30d: recent.length,
      },
      series: days.map((d) => ({ date: d, enrollments: enrollSeries.get(d) ?? 0, earningsUsd: revenueSeries.get(d) ?? 0 })),
      courses: courses.map((c) => ({
        id: c.id,
        title: c.title,
        slug: c.slug,
        status: c.status,
        students: c.enrollmentCount,
        rating: Number(c.ratingAvg),
        ratingCount: c.ratingCount,
        earningsUsd: revenueByCourse.get(c.id) ?? 0,
        avgProgress: c.enrollments.length ? Math.round(c.enrollments.reduce((s, e) => s + e.progressPercent, 0) / c.enrollments.length) : 0,
        completions: c.enrollments.filter((e) => e.completedAt).length,
      })),
    };
  }

  /** getStudentProgressList for one course. */
  async students(user: AuthUser, courseId: string) {
    await this.owned(user, courseId);
    const rows = await this.prisma.enrollment.findMany({
      where: { courseId },
      include: { user: { select: { id: true, name: true, email: true, phone: true, avatarKey: true } } },
      orderBy: { enrolledAt: 'desc' },
      take: 200,
    });
    return rows.map((e) => ({
      ...this.presenter.person(e.user),
      contact: e.user.email ?? e.user.phone,
      progressPercent: e.progressPercent,
      paid: e.source === 'PURCHASE',
      enrolledAt: e.enrolledAt.toISOString(),
      completedAt: e.completedAt?.toISOString() ?? null,
    }));
  }

  // ---------------------------------------------------------------- helpers

  private async owned(user: AuthUser, courseId: string) {
    const c = await this.prisma.course.findFirst({ where: { id: courseId, deletedAt: null } });
    if (!c || (c.instructorId !== user.id && user.role !== 'ADMIN')) throw AppException.notFound('Course');
    return c;
  }

  /** Courses waiting for review are frozen so the reviewer sees what was submitted. */
  private async editable(user: AuthUser, courseId: string) {
    const c = await this.owned(user, courseId);
    if ((LOCKED_STATUSES as readonly string[]).includes(c.status)) {
      throw new AppException(ErrorCode.COURSE_LOCKED, HttpStatus.CONFLICT, 'The course is under review and cannot be edited');
    }
    return c;
  }

  private async lessonCourse(user: AuthUser, lessonId: string) {
    const lesson = await this.prisma.lesson.findUnique({ where: { id: lessonId }, include: { section: { select: { courseId: true } } } });
    if (!lesson) throw AppException.notFound('Lesson');
    await this.editable(user, lesson.section.courseId);
    return { courseId: lesson.section.courseId, lesson };
  }

  private async refreshStats(tx: Tx, courseId: string) {
    const agg = await tx.lesson.aggregate({ where: { section: { courseId } }, _count: true, _sum: { durationSec: true } });
    await tx.course.update({ where: { id: courseId }, data: { lessonCount: agg._count, totalDurationSec: agg._sum.durationSec ?? 0 } });
  }

  private async usdToMmk() {
    const fx = await this.prisma.exchangeRate.findFirst({ where: { base: 'USD', quote: 'MMK' }, orderBy: { effectiveAt: 'desc' } });
    return fx ? Number(fx.rate) : 4500;
  }
}
