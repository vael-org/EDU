import { HttpStatus, Injectable } from '@nestjs/common';
import type { CourseStatus, OrderStatus } from '@prisma/client';
import { ErrorCode, Paginated } from '@edu/shared';
import { AppException } from '../../common/app-exception';
import type { AuthUser, RequestContext } from '../../common/decorators/auth';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { courseCardInclude, CoursePresenter } from '../catalog/course.presenter';
import { orderInclude, toOrderDto } from '../commerce/commerce.service';
import { InAppNotifications } from '../notifications/notifications.service';

@Injectable()
export class AdminCommerceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly presenter: CoursePresenter,
    private readonly audit: AuditService,
    private readonly notifications: InAppNotifications,
  ) {}

  // ------------------------------------------------------------ moderation

  async courses(status: CourseStatus) {
    const rows = await this.prisma.course.findMany({
      where: { status, deletedAt: null },
      include: courseCardInclude,
      orderBy: status === 'PENDING_REVIEW' ? { submittedAt: 'asc' } : { updatedAt: 'desc' },
    });
    return rows.map((c) => ({ ...this.presenter.card(c), submittedAt: c.submittedAt?.toISOString() ?? null, rejectionReason: c.rejectionReason }));
  }

  async counts() {
    const [pendingCourses, pendingApplications, openSupport] = await Promise.all([
      this.prisma.course.count({ where: { status: 'PENDING_REVIEW', deletedAt: null } }),
      this.prisma.instructorProfile.count({ where: { status: 'PENDING' } }),
      this.prisma.supportTicket.count({ where: { status: 'OPEN' } }),
    ]);
    return { pendingCourses, pendingApplications, openSupport };
  }

  approveCourse(actor: AuthUser, id: string, ctx: RequestContext) {
    return this.moderate(actor, id, ctx, 'PENDING_REVIEW', 'PUBLISHED', 'course.approve');
  }
  rejectCourse(actor: AuthUser, id: string, reason: string, ctx: RequestContext) {
    return this.moderate(actor, id, ctx, 'PENDING_REVIEW', 'REJECTED', 'course.reject', reason);
  }
  unpublishCourse(actor: AuthUser, id: string, reason: string, ctx: RequestContext) {
    return this.moderate(actor, id, ctx, 'PUBLISHED', 'UNPUBLISHED', 'course.unpublish', reason);
  }

  private async moderate(actor: AuthUser, id: string, ctx: RequestContext, from: CourseStatus, to: CourseStatus, action: string, reason?: string) {
    const course = await this.prisma.course.findFirst({ where: { id, deletedAt: null } });
    if (!course) throw AppException.notFound('Course');
    if (course.status !== from) throw new AppException(ErrorCode.CONFLICT, HttpStatus.CONFLICT, `Course is ${course.status.toLowerCase()}, not ${from.toLowerCase()}`);
    await this.prisma.$transaction(async (tx) => {
      await tx.course.update({
        where: { id },
        data: {
          status: to,
          moderatedById: actor.id,
          moderatedAt: new Date(),
          rejectionReason: to === 'PUBLISHED' ? null : (reason ?? null),
          ...(to === 'PUBLISHED' && { publishedAt: course.publishedAt ?? new Date() }),
        },
      });
      await this.audit.log({ actorId: actor.id, action, targetType: 'course', targetId: id, metadata: reason ? { reason } : undefined, ip: ctx.ip }, tx);
      const message =
        to === 'PUBLISHED' ? `“${course.title}” is live in the catalog.` : `“${course.title}” was ${to === 'REJECTED' ? 'not approved' : 'unpublished'}: ${reason}`;
      await this.notifications.notify(course.instructorId, 'COURSE_MODERATION', to === 'PUBLISHED' ? 'Course approved' : 'Course needs changes', message, { courseId: id }, tx);
    });
    return { id, status: to };
  }

  // -------------------------------------------------------------- payments

  async transactions(q: { page: number; pageSize: number; status?: OrderStatus }): Promise<Paginated<ReturnType<typeof toOrderDto>>> {
    const where = q.status ? { status: q.status } : {};
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.order.count({ where }),
      this.prisma.order.findMany({ where, include: orderInclude, orderBy: { createdAt: 'desc' }, skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
    ]);
    return { total, page: q.page, pageSize: q.pageSize, items: rows.map(toOrderDto) };
  }

  // --------------------------------------------------------------- revenue

  /** getRevenueDashboard: euro cents. Orders in legacy currencies (an earlier market) are left out. */
  async revenue(days: number) {
    const since = new Date(Date.now() - (days - 1) * 86_400_000);
    since.setUTCHours(0, 0, 0, 0);

    const [items, newUsers, enrollments, prevItems] = await Promise.all([
      this.prisma.orderItem.findMany({
        where: { order: { status: 'PAID', currency: 'EUR', paidAt: { gte: since } } },
        include: {
          order: { select: { currency: true, paidAt: true, id: true } },
          course: { select: { id: true, title: true, slug: true, instructor: { select: { id: true, name: true } } } },
        },
      }),
      this.prisma.user.count({ where: { createdAt: { gte: since } } }),
      this.prisma.enrollment.count({ where: { enrolledAt: { gte: since } } }),
      this.prisma.orderItem.aggregate({
        where: { order: { status: 'PAID', currency: 'EUR', paidAt: { gte: new Date(since.getTime() - days * 86_400_000), lt: since } } },
        _count: true,
      }),
    ]);

    const series = new Map<string, { gross: number; platform: number; orders: Set<string> }>();
    for (let i = 0; i < days; i++) {
      series.set(new Date(since.getTime() + i * 86_400_000).toISOString().slice(0, 10), { gross: 0, platform: 0, orders: new Set() });
    }
    const byCourse = new Map<string, { title: string; slug: string; instructor: string; gross: number; sales: number }>();
    const byInstructor = new Map<string, { name: string; gross: number; earnings: number; sales: number }>();
    const totals = { gross: 0, platform: 0, instructor: 0, sales: items.length };
    const orderIds = new Set<string>();

    for (const it of items) {
      const gross = it.finalPrice;
      const fee = it.platformFee;
      totals.gross += gross;
      totals.platform += fee;
      totals.instructor += gross - fee;
      orderIds.add(it.order.id);
      const day = it.order.paidAt && series.get(it.order.paidAt.toISOString().slice(0, 10));
      if (day) {
        day.gross += gross;
        day.platform += fee;
        day.orders.add(it.order.id);
      }
      const c = byCourse.get(it.course.id) ?? { title: it.course.title, slug: it.course.slug, instructor: it.course.instructor.name, gross: 0, sales: 0 };
      c.gross += gross;
      c.sales += 1;
      byCourse.set(it.course.id, c);
      const ins = byInstructor.get(it.course.instructor.id) ?? { name: it.course.instructor.name, gross: 0, earnings: 0, sales: 0 };
      ins.gross += gross;
      ins.earnings += gross - fee;
      ins.sales += 1;
      byInstructor.set(it.course.instructor.id, ins);
    }

    return {
      days,
      currency: 'EUR' as const,
      totals: { ...totals, orders: orderIds.size, newUsers, enrollments, previousPeriodSales: prevItems._count },
      series: [...series.entries()].map(([date, v]) => ({ date, gross: v.gross, platform: v.platform, orders: v.orders.size })),
      topCourses: [...byCourse.values()].sort((a, b) => b.gross - a.gross).slice(0, 8),
      topInstructors: [...byInstructor.values()].sort((a, b) => b.gross - a.gross).slice(0, 8),
    };
  }
}
