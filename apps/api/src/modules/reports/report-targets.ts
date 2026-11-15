import { HttpStatus } from '@nestjs/common';
import type { ReportTarget } from '@prisma/client';
import { ErrorCode } from '@edu/shared';
import { AppException } from '../../common/app-exception';
import type { AuthUser } from '../../common/decorators/auth';
import type { PrismaService } from '../../infra/prisma/prisma.service';
import type { LearningService } from '../learning/learning.service';

export interface ResolvedTarget {
  /** Who is responsible for the reported thing. */
  reportedUserId: string | null;
  courseId: string | null;
  /** One line describing what was reported, for lists. */
  summary: string;
}

const notFound = () => AppException.notFound('Reported item');

/**
 * Finds what is being reported, who is responsible for it, and checks that the
 * reporter could actually see it (no reporting things you have no access to).
 */
export async function resolveTarget(
  prisma: PrismaService,
  learning: LearningService,
  user: AuthUser,
  type: ReportTarget,
  id: string,
): Promise<ResolvedTarget> {
  switch (type) {
    case 'LESSON': {
      const l = await prisma.lesson.findUnique({ where: { id }, include: { section: { include: { course: { select: { id: true, title: true, instructorId: true, status: true } } } } } });
      if (!l) throw notFound();
      const c = l.section.course;
      const visible = (await learning.access(user, c.id)) || (l.isPreview && c.status === 'PUBLISHED');
      if (!visible) throw notFound();
      return { reportedUserId: c.instructorId, courseId: c.id, summary: `Lesson “${l.title}” in ${c.title}` };
    }
    case 'COURSE': {
      const c = await prisma.course.findFirst({ where: { id, deletedAt: null } });
      if (!c || (c.status !== 'PUBLISHED' && !(await learning.access(user, c.id)))) throw notFound();
      return { reportedUserId: c.instructorId, courseId: c.id, summary: `Course “${c.title}”` };
    }
    case 'REVIEW': {
      const r = await prisma.review.findUnique({ where: { id }, include: { course: { select: { title: true } } } });
      if (!r) throw notFound();
      return { reportedUserId: r.userId, courseId: r.courseId, summary: `Review of ${r.course.title}` };
    }
    case 'LESSON_QUESTION': {
      const q = await prisma.lessonQuestion.findUnique({ where: { id }, include: { lesson: { include: { section: { select: { courseId: true } } } } } });
      if (!q || !(await learning.access(user, q.lesson.section.courseId))) throw notFound();
      return { reportedUserId: q.userId, courseId: q.lesson.section.courseId, summary: `Question “${q.title}”` };
    }
    case 'LESSON_ANSWER': {
      const a = await prisma.lessonAnswer.findUnique({ where: { id }, include: { question: { include: { lesson: { include: { section: { select: { courseId: true } } } } } } } });
      if (!a || !(await learning.access(user, a.question.lesson.section.courseId))) throw notFound();
      return { reportedUserId: a.userId, courseId: a.question.lesson.section.courseId, summary: `Reply to “${a.question.title}”` };
    }
    case 'MESSAGE': {
      const m = await prisma.message.findUnique({ where: { id }, include: { conversation: true } });
      if (!m || (m.conversation.learnerId !== user.id && m.conversation.instructorId !== user.id)) throw notFound();
      return { reportedUserId: m.senderId, courseId: null, summary: 'Chat message' };
    }
    case 'USER': {
      const u = await prisma.user.findUnique({ where: { id } });
      if (!u || u.status === 'DELETED') throw notFound();
      return { reportedUserId: u.id, courseId: null, summary: `User ${u.name}` };
    }
  }
  throw new AppException(ErrorCode.BAD_REQUEST, HttpStatus.BAD_REQUEST, 'Unknown report target');
}
