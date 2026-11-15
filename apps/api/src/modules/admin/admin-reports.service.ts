import { HttpStatus, Injectable } from '@nestjs/common';
import type { Prisma, ReportStatus } from '@prisma/client';
import { ErrorCode, ResolveReportSchema } from '@edu/shared';
import type { z } from 'zod';
import { AppException } from '../../common/app-exception';
import type { AuthUser, RequestContext } from '../../common/decorators/auth';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CoursePresenter } from '../catalog/course.presenter';
import { InAppNotifications } from '../notifications/notifications.service';
import { ReportsService } from '../reports/reports.service';
import { AdminUsersService } from './admin-users.service';

const OUTCOME: Record<string, string> = {
  DISMISS: 'We reviewed it and found no rule was broken.',
  HIDE_CONTENT: 'We removed the content you reported.',
  SUSPEND_USER: 'We suspended the account responsible.',
  BAN_USER: 'We banned the account responsible.',
};

@Injectable()
export class AdminReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly presenter: CoursePresenter,
    private readonly users: AdminUsersService,
    private readonly audit: AuditService,
    private readonly notifications: InAppNotifications,
    private readonly reports: ReportsService,
  ) {}

  async list(status: ReportStatus) {
    const rows = await this.prisma.report.findMany({
      where: { status },
      orderBy: { createdAt: status === 'OPEN' ? 'asc' : 'desc' },
      take: 100,
      include: {
        reporter: { select: { id: true, name: true, avatarKey: true, email: true, phone: true } },
        reportedUser: { select: { id: true, name: true, avatarKey: true, email: true, phone: true, role: true, status: true } },
        resolvedBy: { select: { name: true } },
      },
    });
    const reportedIds = [...new Set(rows.map((r) => r.reportedUserId).filter((x): x is string => !!x))];
    const counts = await this.prisma.report.groupBy({ by: ['reportedUserId'], where: { reportedUserId: { in: reportedIds } }, _count: true });
    const openCounts = await this.prisma.report.groupBy({ by: ['reportedUserId'], where: { reportedUserId: { in: reportedIds }, status: 'OPEN' }, _count: true });
    const total = new Map(counts.map((c) => [c.reportedUserId, c._count]));
    const open = new Map(openCounts.map((c) => [c.reportedUserId, c._count]));

    return Promise.all(
      rows.map(async (r) => ({
        id: r.id,
        targetType: r.targetType,
        targetId: r.targetId,
        reason: r.reason,
        details: r.details,
        status: r.status,
        resolution: r.resolution,
        resolvedBy: r.resolvedBy?.name ?? null,
        resolvedAt: r.resolvedAt?.toISOString() ?? null,
        createdAt: r.createdAt.toISOString(),
        reporter: { ...this.presenter.person(r.reporter), contact: r.reporter.email ?? r.reporter.phone },
        reportedUser: r.reportedUser && {
          ...this.presenter.person(r.reportedUser),
          contact: r.reportedUser.email ?? r.reportedUser.phone,
          role: r.reportedUser.role,
          status: r.reportedUser.status,
          reportsTotal: total.get(r.reportedUser.id) ?? 0,
          reportsOpen: open.get(r.reportedUser.id) ?? 0,
        },
        context: await this.context(r.targetType, r.targetId),
      })),
    );
  }

  openCount() {
    return this.prisma.report.count({ where: { status: 'OPEN' } });
  }

  /** What the reviewer needs to judge the report, without leaving the queue. */
  private async context(type: string, id: string): Promise<{ title: string; body?: string; link?: string; hidden?: boolean; thread?: { from: string; body: string; reported: boolean }[] }> {
    switch (type) {
      case 'LESSON': {
        const l = await this.prisma.lesson.findUnique({ where: { id }, include: { section: { include: { course: { select: { slug: true, title: true, status: true } } } } } });
        if (!l) return { title: 'Deleted lesson' };
        return { title: `${l.title} — ${l.section.course.title}`, body: `Course status: ${l.section.course.status.toLowerCase().replace('_', ' ')}`, link: `/learn/${l.section.course.slug}/${l.id}` };
      }
      case 'COURSE': {
        const c = await this.prisma.course.findUnique({ where: { id } });
        return c ? { title: c.title, body: `Status: ${c.status.toLowerCase().replace('_', ' ')}`, link: `/courses/${c.slug}` } : { title: 'Deleted course' };
      }
      case 'REVIEW': {
        const r = await this.prisma.review.findUnique({ where: { id }, include: { course: { select: { slug: true, title: true } } } });
        return r ? { title: `${r.rating}★ review of ${r.course.title}`, body: r.body ?? '(no text)', link: `/courses/${r.course.slug}`, hidden: r.status === 'HIDDEN' } : { title: 'Deleted review' };
      }
      case 'LESSON_QUESTION': {
        const q = await this.prisma.lessonQuestion.findUnique({ where: { id } });
        return q ? { title: q.title, body: q.body, hidden: q.status === 'HIDDEN' } : { title: 'Deleted question' };
      }
      case 'LESSON_ANSWER': {
        const a = await this.prisma.lessonAnswer.findUnique({ where: { id } });
        return a ? { title: 'Q&A reply', body: a.body, hidden: a.status === 'HIDDEN' } : { title: 'Deleted reply' };
      }
      case 'MESSAGE': {
        const m = await this.prisma.message.findUnique({ where: { id } });
        if (!m) return { title: 'Deleted message' };
        // The reported message with the few messages before it, so tone can be judged in context.
        const before = await this.prisma.message.findMany({
          where: { conversationId: m.conversationId, createdAt: { lte: m.createdAt } },
          orderBy: { createdAt: 'desc' },
          take: 5,
          include: { sender: { select: { name: true } } },
        });
        return {
          title: 'Chat message',
          body: m.body,
          hidden: !!m.hiddenAt,
          thread: before.reverse().map((x) => ({ from: x.sender.name, body: x.body, reported: x.id === m.id })),
        };
      }
      case 'USER': {
        const u = await this.prisma.user.findUnique({ where: { id }, select: { name: true, role: true } });
        return { title: u ? `${u.name} (${u.role.toLowerCase()})` : 'Deleted user' };
      }
    }
    return { title: type };
  }

  async resolve(actor: AuthUser, id: string, input: z.output<typeof ResolveReportSchema>, ctx: RequestContext) {
    const report = await this.prisma.report.findUnique({ where: { id }, include: { reportedUser: { select: { id: true, role: true } } } });
    if (!report) throw AppException.notFound('Report');
    if (report.status !== 'OPEN') throw new AppException(ErrorCode.CONFLICT, HttpStatus.CONFLICT, 'This report was already handled');

    const needsUser = input.action === 'BAN_USER' || input.action === 'SUSPEND_USER';
    if (needsUser && !report.reportedUserId) throw new AppException(ErrorCode.BAD_REQUEST, HttpStatus.BAD_REQUEST, 'No account is attached to this report');
    if (input.action === 'HIDE_CONTENT' && report.targetType === 'USER') throw new AppException(ErrorCode.BAD_REQUEST, HttpStatus.BAD_REQUEST, 'A user report has no content to hide; suspend or ban instead');

    if (input.action === 'HIDE_CONTENT') await this.hide(actor, report.targetType, report.targetId, input.note);
    if (input.action === 'SUSPEND_USER') {
      await this.users.suspend(actor, report.reportedUserId!, new Date(Date.now() + (input.suspendDays ?? 7) * 86_400_000), `Report: ${input.note}`, ctx);
    }
    if (input.action === 'BAN_USER') {
      await this.users.ban(actor, report.reportedUserId!, `Report: ${input.note}`, ctx);
      // A banned instructor's courses leave the catalog; learners who paid keep access.
      if (report.reportedUser?.role === 'INSTRUCTOR') {
        await this.prisma.course.updateMany({
          where: { instructorId: report.reportedUserId!, status: 'PUBLISHED' },
          data: { status: 'UNPUBLISHED', rejectionReason: 'Instructor account banned', moderatedById: actor.id, moderatedAt: new Date() },
        });
      }
    }

    // Close every open report about the same thing (and, after a ban, about the same person).
    const sameTarget: Prisma.ReportWhereInput = { targetType: report.targetType, targetId: report.targetId };
    const scope: Prisma.ReportWhereInput = {
      status: 'OPEN',
      OR: input.action === 'BAN_USER' ? [sameTarget, { reportedUserId: report.reportedUserId }] : [sameTarget],
    };
    const closing = await this.prisma.report.findMany({ where: scope, select: { id: true, reporterId: true } });
    await this.prisma.report.updateMany({
      where: { id: { in: closing.map((c) => c.id) } },
      data: {
        status: input.action === 'DISMISS' ? 'DISMISSED' : 'RESOLVED',
        resolution: `${input.action}: ${input.note}`,
        resolvedById: actor.id,
        resolvedAt: new Date(),
      },
    });
    await this.audit.log({ actorId: actor.id, action: `report.${input.action.toLowerCase()}`, targetType: 'report', targetId: id, metadata: { note: input.note, closed: closing.length }, ip: ctx.ip });

    for (const reporterId of new Set(closing.map((c) => c.reporterId))) {
      await this.notifications.notify(reporterId, 'REPORT_UPDATE', 'Your report was reviewed', `${OUTCOME[input.action]} Thank you for helping keep EDU safe.`, { reportId: id });
    }
    return { id, action: input.action, closed: closing.length };
  }

  private async hide(actor: AuthUser, type: string, id: string, note: string) {
    switch (type) {
      case 'REVIEW': {
        const r = await this.prisma.review.update({ where: { id }, data: { status: 'HIDDEN' } });
        const agg = await this.prisma.review.aggregate({ where: { courseId: r.courseId, status: 'VISIBLE' }, _avg: { rating: true }, _count: true });
        await this.prisma.course.update({ where: { id: r.courseId }, data: { ratingAvg: agg._avg.rating ?? 0, ratingCount: agg._count } });
        return;
      }
      case 'LESSON_QUESTION':
        await this.prisma.lessonQuestion.update({ where: { id }, data: { status: 'HIDDEN' } });
        return;
      case 'LESSON_ANSWER':
        await this.prisma.lessonAnswer.update({ where: { id }, data: { status: 'HIDDEN' } });
        return;
      case 'MESSAGE':
        await this.prisma.message.update({ where: { id }, data: { hiddenAt: new Date() } });
        return;
      case 'LESSON':
      case 'COURSE': {
        const courseId = type === 'COURSE' ? id : (await this.prisma.lesson.findUniqueOrThrow({ where: { id }, include: { section: true } })).section.courseId;
        const c = await this.prisma.course.findUniqueOrThrow({ where: { id: courseId } });
        if (c.status === 'PUBLISHED') {
          await this.prisma.course.update({ where: { id: courseId }, data: { status: 'UNPUBLISHED', rejectionReason: `Removed after a report: ${note}`, moderatedById: actor.id, moderatedAt: new Date() } });
          await this.notifications.notify(c.instructorId, 'COURSE_MODERATION', 'Course unpublished after a report', `“${c.title}” was taken down: ${note}. Fix it and resubmit for review.`, { courseId });
        }
        return;
      }
    }
  }
}
