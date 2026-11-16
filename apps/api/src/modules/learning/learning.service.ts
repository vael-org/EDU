import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { LessonType } from '@prisma/client';
import { randomBytes } from 'node:crypto';
import QRCode from 'qrcode';
import {
  CertificateDto,
  CompletionDto,
  CurriculumDto,
  ErrorCode,
  LessonDto,
  MyCourseDto,
  QuizResultDto,
} from '@edu/shared';
import { AppException } from '../../common/app-exception';
import type { AuthUser } from '../../common/decorators/auth';
import { ENV, type Env } from '../../config/env';
import { isUniqueViolation, PrismaService, type Tx } from '../../infra/prisma/prisma.service';
import { courseCardInclude, CoursePresenter, MediaUrls } from '../catalog/course.presenter';
import { InAppNotifications } from '../notifications/notifications.service';
import { gradeQuiz } from './quiz-grading';
import { completionLengthSec, creditedSeconds, WATCHED_RATIO_FOR_COMPLETION } from './watch-credit';

export type CourseAccess = 'enrolled' | 'owner' | 'admin' | null;

@Injectable()
export class LearningService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly presenter: CoursePresenter,
    private readonly media: MediaUrls,
    private readonly notifications: InAppNotifications,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async access(user: AuthUser | undefined, courseId: string): Promise<CourseAccess> {
    if (!user) return null;
    if (user.role === 'ADMIN') return 'admin';
    const course = await this.prisma.course.findUnique({ where: { id: courseId }, select: { instructorId: true } });
    if (course?.instructorId === user.id) return 'owner';
    const e = await this.prisma.enrollment.findUnique({ where: { userId_courseId: { userId: user.id, courseId } } });
    return e?.status === 'ACTIVE' ? 'enrolled' : null;
  }

  // ------------------------------------------------------------ My courses

  async myCourses(userId: string): Promise<MyCourseDto[]> {
    const rows = await this.prisma.enrollment.findMany({
      where: { userId, status: 'ACTIVE' },
      include: { course: { include: courseCardInclude } },
      orderBy: { updatedAt: 'desc' },
    });
    const certs = await this.prisma.certificate.findMany({ where: { userId, revokedAt: null }, select: { courseId: true, serial: true } });
    const serials = new Map(certs.map((c) => [c.courseId, c.serial]));
    return rows.map((e) => ({
      course: this.presenter.card(e.course),
      progressPercent: e.progressPercent,
      lastLessonId: e.lastLessonId,
      completedAt: e.completedAt?.toISOString() ?? null,
      enrolledAt: e.enrolledAt.toISOString(),
      certificateSerial: serials.get(e.courseId) ?? null,
    }));
  }

  // ------------------------------------------------------------ Curriculum

  async curriculum(user: AuthUser | undefined, slug: string): Promise<CurriculumDto> {
    const course = await this.prisma.course.findFirst({
      where: { slug, deletedAt: null },
      include: {
        instructor: { select: { id: true, name: true, avatarKey: true } },
        sections: { orderBy: { position: 'asc' }, include: { lessons: { orderBy: { position: 'asc' } } } },
      },
    });
    if (!course) throw AppException.notFound('Course');
    const access = await this.access(user, course.id);
    if (!access && course.status !== 'PUBLISHED') throw AppException.notFound('Course');

    const lessonIds = course.sections.flatMap((s) => s.lessons.map((l) => l.id));
    const [progress, enrollment, cert] = user
      ? await Promise.all([
          this.prisma.lessonProgress.findMany({ where: { userId: user.id, lessonId: { in: lessonIds } } }),
          this.prisma.enrollment.findUnique({ where: { userId_courseId: { userId: user.id, courseId: course.id } } }),
          this.prisma.certificate.findUnique({ where: { userId_courseId: { userId: user.id, courseId: course.id } } }),
        ])
      : [[], null, null];
    const done = new Set(progress.filter((p) => p.completedAt).map((p) => p.lessonId));

    return {
      course: { id: course.id, slug: course.slug, title: course.title, isFree: course.isFree, instructor: this.presenter.person(course.instructor) },
      access: access ?? 'preview',
      progressPercent: enrollment?.progressPercent ?? 0,
      lastLessonId: enrollment?.lastLessonId ?? null,
      certificateSerial: cert?.serial ?? null,
      sections: course.sections.map((s) => ({
        id: s.id,
        title: s.title,
        lessons: s.lessons.map((l) => ({
          id: l.id,
          title: l.title,
          type: l.type,
          durationSec: l.durationSec,
          isPreview: l.isPreview,
          completed: done.has(l.id),
          locked: !access && !l.isPreview,
        })),
      })),
    };
  }

  // ---------------------------------------------------------------- Lesson

  async lesson(user: AuthUser | undefined, lessonId: string): Promise<LessonDto> {
    const lesson = await this.prisma.lesson.findUnique({
      where: { id: lessonId },
      include: {
        section: { include: { course: { select: { id: true, slug: true, status: true, sections: { orderBy: { position: 'asc' }, select: { lessons: { orderBy: { position: 'asc' }, select: { id: true } } } } } } } },
        video: { include: { subtitles: true } },
        quiz: { include: { questions: { orderBy: { position: 'asc' }, include: { options: { orderBy: { position: 'asc' } } } } } },
      },
    });
    if (!lesson) throw AppException.notFound('Lesson');
    const course = lesson.section.course;
    const access = await this.access(user, course.id);
    if (!access && !(lesson.isPreview && course.status === 'PUBLISHED')) {
      throw new AppException(ErrorCode.NOT_ENROLLED, HttpStatus.FORBIDDEN, 'Enroll to watch this lesson');
    }

    const order = course.sections.flatMap((s) => s.lessons.map((l) => l.id));
    const idx = order.indexOf(lesson.id);
    const [progress, attempts] = user
      ? await Promise.all([
          this.prisma.lessonProgress.findUnique({ where: { userId_lessonId: { userId: user.id, lessonId } } }),
          lesson.quiz ? this.prisma.quizAttempt.findMany({ where: { quizId: lesson.quiz.id, userId: user.id, submittedAt: { not: null } } }) : [],
        ])
      : [null, []];
    if (user && access === 'enrolled') {
      await this.prisma.enrollment.update({ where: { userId_courseId: { userId: user.id, courseId: course.id } }, data: { lastLessonId: lesson.id } });
    }
    const best = attempts.reduce<{ score: number; passed: boolean } | null>(
      (b, a) => (a.score !== null && (!b || a.score > b.score) ? { score: a.score, passed: !!a.passed } : b),
      null,
    );

    return {
      id: lesson.id,
      title: lesson.title,
      type: lesson.type,
      durationSec: lesson.durationSec,
      courseId: course.id,
      courseSlug: course.slug,
      sectionTitle: lesson.section.title,
      articleBody: lesson.articleBody,
      video: lesson.video?.hlsMasterKey
        ? {
            url: this.media.url(lesson.video.hlsMasterKey)!,
            subtitles: lesson.video.subtitles.map((s) => ({ language: s.language, label: s.label, url: this.media.url(s.fileKey)! })),
          }
        : null,
      quiz: lesson.quiz
        ? {
            id: lesson.quiz.id,
            passingScore: lesson.quiz.passingScore,
            // isCorrect is never sent before an attempt is graded
            questions: lesson.quiz.questions.map((q) => ({ id: q.id, type: q.type, prompt: q.prompt, options: q.options.map((o) => ({ id: o.id, text: o.text })) })),
            bestAttempt: best,
            attemptCount: attempts.length,
          }
        : null,
      progress: { positionSec: progress?.positionSec ?? 0, completed: !!progress?.completedAt },
      prevLessonId: idx > 0 ? order[idx - 1]! : null,
      nextLessonId: idx >= 0 && idx < order.length - 1 ? order[idx + 1]! : null,
    };
  }

  // -------------------------------------------------------------- Progress

  async saveProgress(user: AuthUser, lessonId: string, positionSec: number, durationSec?: number): Promise<CompletionDto | null> {
    const { courseId, access, type, lessonDurationSec } = await this.requireLessonAccess(user, lessonId);
    const existing = await this.prisma.lessonProgress.findUnique({ where: { userId_lessonId: { userId: user.id, lessonId } } });
    let watchedSec = 0;
    let maxPositionSec = positionSec;
    if (!existing) {
      try {
        await this.prisma.lessonProgress.create({ data: { userId: user.id, lessonId, positionSec, maxPositionSec: positionSec } });
      } catch (e) {
        // Another report (second tab) or a manual completion created the row first: this one lost the race.
        if (isUniqueViolation(e)) return null;
        throw e;
      }
    } else {
      watchedSec = existing.watchedSec + creditedSeconds(existing.positionSec, positionSec, (Date.now() - existing.updatedAt.getTime()) / 1000);
      maxPositionSec = Math.max(existing.maxPositionSec, positionSec);
      // Conditional on the row being unchanged since it was read, so parallel copies of one report credit it
      // once. A report that loses (second tab, racing a complete/unmark) is dropped, resume point included.
      const saved = await this.prisma.lessonProgress.updateMany({
        where: { id: existing.id, updatedAt: existing.updatedAt },
        data: { positionSec, maxPositionSec, watchedSec },
      });
      if (saved.count === 0) return null;
    }
    // Auto-complete video lessons once most of the video has actually been played (rewatched parts count
    // again: "played", not "distinct seconds seen").
    const lengthSec = completionLengthSec(lessonDurationSec, durationSec, maxPositionSec);
    if (type === 'VIDEO' && !existing?.completedAt && lengthSec > 0 && watchedSec >= lengthSec * WATCHED_RATIO_FOR_COMPLETION) {
      return this.complete(user, lessonId, { courseId, access, type });
    }
    return null;
  }

  async complete(user: AuthUser, lessonId: string, known?: { courseId: string; access: CourseAccess; type: LessonType }): Promise<CompletionDto> {
    const { courseId, access, type } = known ?? (await this.requireLessonAccess(user, lessonId));
    if (type === 'QUIZ') throw new AppException(ErrorCode.BAD_REQUEST, HttpStatus.BAD_REQUEST, 'Pass the quiz to complete this lesson');
    await this.prisma.lessonProgress.upsert({
      where: { userId_lessonId: { userId: user.id, lessonId } },
      update: { completedAt: new Date() },
      create: { userId: user.id, lessonId, completedAt: new Date() },
    });
    return this.recompute(user.id, courseId, access);
  }

  /** The learner takes a completion back. Watched time starts over, so a video has to be watched again to
   *  auto-complete. Quizzes stay complete once passed. The course's completion date and any certificate
   *  already issued are kept (certificates are issued once). */
  async uncomplete(user: AuthUser, lessonId: string): Promise<CompletionDto> {
    const { courseId, access, type } = await this.requireLessonAccess(user, lessonId);
    if (type === 'QUIZ') throw new AppException(ErrorCode.BAD_REQUEST, HttpStatus.BAD_REQUEST, 'A passed quiz stays complete');
    await this.prisma.lessonProgress.updateMany({ where: { userId: user.id, lessonId }, data: { completedAt: null, watchedSec: 0 } });
    return this.recompute(user.id, courseId, access);
  }

  async submitQuiz(user: AuthUser, quizId: string, answers: Record<string, string[]>): Promise<QuizResultDto> {
    const quiz = await this.prisma.quiz.findUnique({
      where: { id: quizId },
      include: { lesson: { include: { section: { select: { courseId: true } } } }, questions: { orderBy: { position: 'asc' }, include: { options: true } } },
    });
    if (!quiz) throw AppException.notFound('Quiz');
    const courseId = quiz.lesson.section.courseId;
    const access = await this.access(user, courseId);
    if (!access) throw new AppException(ErrorCode.NOT_ENROLLED, HttpStatus.FORBIDDEN, 'Enroll to take this quiz');

    const previous = await this.prisma.quizAttempt.count({ where: { quizId, userId: user.id } });
    if (quiz.maxAttempts && previous >= quiz.maxAttempts) {
      throw new AppException(ErrorCode.QUIZ_ATTEMPTS_EXCEEDED, HttpStatus.CONFLICT, 'No attempts left');
    }

    const { graded, score, passed } = gradeQuiz(quiz.questions, answers, quiz.passingScore);
    const attempt = await this.prisma.quizAttempt
      .create({
        data: {
          quizId,
          userId: user.id,
          attemptNo: previous + 1,
          score,
          passed,
          submittedAt: new Date(),
          answers: { create: graded.map((g) => ({ questionId: g.questionId, selectedOptionIds: g.selectedOptionIds, isCorrect: g.isCorrect, pointsAwarded: g.pointsAwarded })) },
        },
      })
      .catch((e: unknown) => {
        // The same submission sent twice at once: both counted the same attempts, the database kept one, and
        // this duplicate doesn't use up another attempt. (One that arrives after the first finished, e.g. from
        // a second tab, is counted as the next attempt.)
        if (isUniqueViolation(e)) throw new AppException(ErrorCode.QUIZ_ATTEMPT_DUPLICATE, HttpStatus.CONFLICT, 'This attempt was already submitted');
        throw e;
      });

    let completion: CompletionDto = { progressPercent: 0, courseCompleted: false, certificateSerial: null };
    if (passed) {
      await this.prisma.lessonProgress.upsert({
        where: { userId_lessonId: { userId: user.id, lessonId: quiz.lessonId } },
        update: { completedAt: new Date() },
        create: { userId: user.id, lessonId: quiz.lessonId, completedAt: new Date() },
      });
    }
    completion = await this.recompute(user.id, courseId, access);

    const explanations = new Map(quiz.questions.map((q) => [q.id, q.explanation]));
    return {
      ...completion,
      attemptId: attempt.id,
      score,
      passed,
      passingScore: quiz.passingScore,
      questions: graded.map((g) => ({
        id: g.questionId,
        correct: g.isCorrect,
        selectedOptionIds: g.selectedOptionIds,
        correctOptionIds: g.correctOptionIds,
        explanation: explanations.get(g.questionId) ?? null,
      })),
    };
  }

  /**
   * calculateCompletionRate + checkCertificateEligibility: every lesson complete
   * (quiz lessons only complete when passed) → certificate issued once.
   */
  private async recompute(userId: string, courseId: string, access: CourseAccess): Promise<CompletionDto> {
    if (access !== 'enrolled') return { progressPercent: 0, courseCompleted: false, certificateSerial: null };
    const lessons = await this.prisma.lesson.findMany({ where: { section: { courseId } }, select: { id: true } });
    const completed = await this.prisma.lessonProgress.count({
      where: { userId, lessonId: { in: lessons.map((l) => l.id) }, completedAt: { not: null } },
    });
    const percent = lessons.length === 0 ? 0 : Math.floor((completed / lessons.length) * 100);
    const done = lessons.length > 0 && completed === lessons.length;

    return this.prisma.$transaction(async (tx) => {
      const enrollment = await tx.enrollment.update({
        where: { userId_courseId: { userId, courseId } },
        data: { progressPercent: percent },
      });
      let serial: string | null = (await tx.certificate.findUnique({ where: { userId_courseId: { userId, courseId } } }))?.serial ?? null;
      if (done && !enrollment.completedAt) {
        await tx.enrollment.update({ where: { id: enrollment.id }, data: { completedAt: new Date() } });
        serial ??= await this.issueCertificate(tx, userId, courseId);
      }
      return { progressPercent: percent, courseCompleted: done, certificateSerial: serial };
    });
  }

  private async issueCertificate(tx: Tx, userId: string, courseId: string): Promise<string> {
    const [user, course] = await Promise.all([
      tx.user.findUniqueOrThrow({ where: { id: userId } }),
      tx.course.findUniqueOrThrow({ where: { id: courseId }, include: { instructor: { select: { name: true } } } }),
    ]);
    const code = randomBytes(5).toString('hex').toUpperCase(); // 10 chars, unguessable
    const serial = `EDU-${code.slice(0, 5)}-${code.slice(5)}`;
    await tx.certificate.create({
      data: { serial, userId, courseId, learnerName: user.name, courseTitle: course.title, instructorName: course.instructor.name },
    });
    await this.notifications.notify(userId, 'CERTIFICATE_ISSUED', 'Certificate earned 🎉', `You completed ${course.title}.`, { serial }, tx);
    return serial;
  }

  // ---------------------------------------------------------- Certificates

  async myCertificates(userId: string) {
    const rows = await this.prisma.certificate.findMany({
      where: { userId, revokedAt: null },
      include: { course: { select: { slug: true } } },
      orderBy: { issuedAt: 'desc' },
    });
    return rows.map((c) => ({ serial: c.serial, courseTitle: c.courseTitle, courseSlug: c.course.slug, issuedAt: c.issuedAt.toISOString() }));
  }

  /** Public verification: anyone with the serial (or the QR code) can check it. */
  async certificate(serial: string): Promise<CertificateDto> {
    const c = await this.prisma.certificate.findUnique({ where: { serial }, include: { course: { select: { slug: true } } } });
    if (!c) throw AppException.notFound('Certificate');
    const verifyUrl = `${this.env.WEB_URL}/certificates/${c.serial}`;
    return {
      serial: c.serial,
      learnerName: c.learnerName,
      courseTitle: c.courseTitle,
      courseSlug: c.course.slug,
      instructorName: c.instructorName,
      issuedAt: c.issuedAt.toISOString(),
      valid: !c.revokedAt,
      verifyUrl,
      qrSvg: await QRCode.toString(verifyUrl, { type: 'svg', margin: 0, errorCorrectionLevel: 'M' }),
    };
  }

  private async requireLessonAccess(user: AuthUser, lessonId: string) {
    const lesson = await this.prisma.lesson.findUnique({ where: { id: lessonId }, include: { section: { select: { courseId: true } } } });
    if (!lesson) throw AppException.notFound('Lesson');
    const access = await this.access(user, lesson.section.courseId);
    if (!access) throw new AppException(ErrorCode.NOT_ENROLLED, HttpStatus.FORBIDDEN, 'Not enrolled');
    return { courseId: lesson.section.courseId, access, type: lesson.type, lessonDurationSec: lesson.durationSec };
  }
}
