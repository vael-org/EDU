import { HttpStatus, Injectable } from '@nestjs/common';
import type { CourseStatus, OrderStatus } from '@prisma/client';
import { ErrorCode, Paginated } from '@edu/shared';
import { AppException } from '../../common/app-exception';
import type { AuthUser, RequestContext } from '../../common/decorators/auth';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { courseCardInclude, CoursePresenter, MediaUrls } from '../catalog/course.presenter';
import { orderInclude, toOrderDto } from '../commerce/commerce.service';
import { FulfillmentService } from '../commerce/fulfillment.service';
import { toUsdCents } from '../commerce/pricing';
import { InAppNotifications } from '../notifications/notifications.service';

@Injectable()
export class AdminCommerceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly presenter: CoursePresenter,
    private readonly media: MediaUrls,
    private readonly audit: AuditService,
    private readonly fulfillment: FulfillmentService,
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
    const [pendingCourses, pendingPayments] = await Promise.all([
      this.prisma.course.count({ where: { status: 'PENDING_REVIEW', deletedAt: null } }),
      this.prisma.manualPaymentProof.count({ where: { status: 'PENDING' } }),
    ]);
    return { pendingCourses, pendingPayments };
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

  async pendingProofs() {
    const rows = await this.prisma.manualPaymentProof.findMany({
      where: { status: 'PENDING' },
      orderBy: { createdAt: 'asc' },
      include: { payment: { include: { order: { include: orderInclude } } } },
    });
    return rows.map((p) => ({
      id: p.id,
      paymentId: p.paymentId,
      imageUrl: this.media.url(p.imageKey),
      transferRef: p.transferRef,
      bankName: p.bankName,
      submittedAt: p.createdAt.toISOString(),
      order: toOrderDto(p.payment.order),
    }));
  }

  async reviewProof(actor: AuthUser, proofId: string, approve: boolean, note: string | undefined, ctx: RequestContext) {
    const proof = await this.prisma.manualPaymentProof.findUnique({ where: { id: proofId }, include: { payment: { include: { order: true } } } });
    if (!proof || proof.status !== 'PENDING') throw new AppException(ErrorCode.PAYMENT_NOT_PENDING, HttpStatus.CONFLICT, 'Nothing to review');
    await this.prisma.manualPaymentProof.update({
      where: { id: proofId },
      data: { status: approve ? 'APPROVED' : 'REJECTED', reviewedById: actor.id, reviewedAt: new Date(), note: note ?? null },
    });
    if (approve) await this.fulfillment.fulfill(proof.paymentId);
    else {
      await this.fulfillment.fail(proof.paymentId, note ?? 'Transfer could not be verified');
      await this.notifications.notify(proof.payment.order.userId, 'PAYMENT', 'Bank transfer not verified', note ?? 'Please contact support.', { orderId: proof.payment.orderId });
    }
    await this.audit.log({ actorId: actor.id, action: approve ? 'payment.manual_approve' : 'payment.manual_reject', targetType: 'payment', targetId: proof.paymentId, metadata: note ? { note } : undefined, ip: ctx.ip });
    return { id: proofId, status: approve ? 'APPROVED' : 'REJECTED' };
  }

  async transactions(q: { page: number; pageSize: number; status?: OrderStatus }): Promise<Paginated<ReturnType<typeof toOrderDto>>> {
    const where = q.status ? { status: q.status } : {};
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.order.count({ where }),
      this.prisma.order.findMany({ where, include: orderInclude, orderBy: { createdAt: 'desc' }, skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
    ]);
    return { total, page: q.page, pageSize: q.pageSize, items: rows.map(toOrderDto) };
  }

  // --------------------------------------------------------------- revenue

  /** getRevenueDashboard: everything normalized to USD cents at the latest USD→MMK rate. */
  async revenue(days: number) {
    const since = new Date(Date.now() - (days - 1) * 86_400_000);
    since.setUTCHours(0, 0, 0, 0);
    const fxRow = await this.prisma.exchangeRate.findFirst({ where: { base: 'USD', quote: 'MMK' }, orderBy: { effectiveAt: 'desc' } });
    const fx = fxRow ? Number(fxRow.rate) : 4500;

    const [items, newUsers, enrollments, prevItems] = await Promise.all([
      this.prisma.orderItem.findMany({
        where: { order: { status: 'PAID', paidAt: { gte: since } } },
        include: {
          order: { select: { currency: true, paidAt: true, id: true } },
          course: { select: { id: true, title: true, slug: true, instructor: { select: { id: true, name: true } } } },
        },
      }),
      this.prisma.user.count({ where: { createdAt: { gte: since } } }),
      this.prisma.enrollment.count({ where: { enrolledAt: { gte: since } } }),
      this.prisma.orderItem.aggregate({
        where: { order: { status: 'PAID', paidAt: { gte: new Date(since.getTime() - days * 86_400_000), lt: since } } },
        _count: true,
      }),
    ]);

    const series = new Map<string, { grossUsd: number; platformUsd: number; orders: Set<string> }>();
    for (let i = 0; i < days; i++) {
      series.set(new Date(since.getTime() + i * 86_400_000).toISOString().slice(0, 10), { grossUsd: 0, platformUsd: 0, orders: new Set() });
    }
    const byCourse = new Map<string, { title: string; slug: string; instructor: string; grossUsd: number; sales: number }>();
    const byInstructor = new Map<string, { name: string; grossUsd: number; earningsUsd: number; sales: number }>();
    const byCurrency = { USD: 0, MMK: 0 };
    const totals = { grossUsd: 0, platformUsd: 0, instructorUsd: 0, sales: items.length };
    const orderIds = new Set<string>();

    for (const it of items) {
      const cur = it.order.currency;
      const gross = toUsdCents(it.finalPrice, cur, fx);
      const fee = toUsdCents(it.platformFee, cur, fx);
      byCurrency[cur] += it.finalPrice;
      totals.grossUsd += gross;
      totals.platformUsd += fee;
      totals.instructorUsd += gross - fee;
      orderIds.add(it.order.id);
      const day = it.order.paidAt && series.get(it.order.paidAt.toISOString().slice(0, 10));
      if (day) {
        day.grossUsd += gross;
        day.platformUsd += fee;
        day.orders.add(it.order.id);
      }
      const c = byCourse.get(it.course.id) ?? { title: it.course.title, slug: it.course.slug, instructor: it.course.instructor.name, grossUsd: 0, sales: 0 };
      c.grossUsd += gross;
      c.sales += 1;
      byCourse.set(it.course.id, c);
      const ins = byInstructor.get(it.course.instructor.id) ?? { name: it.course.instructor.name, grossUsd: 0, earningsUsd: 0, sales: 0 };
      ins.grossUsd += gross;
      ins.earningsUsd += gross - fee;
      ins.sales += 1;
      byInstructor.set(it.course.instructor.id, ins);
    }

    return {
      days,
      usdToMmk: fx,
      totals: { ...totals, orders: orderIds.size, newUsers, enrollments, previousPeriodSales: prevItems._count },
      byCurrency,
      series: [...series.entries()].map(([date, v]) => ({ date, grossUsd: v.grossUsd, platformUsd: v.platformUsd, orders: v.orders.size })),
      topCourses: [...byCourse.values()].sort((a, b) => b.grossUsd - a.grossUsd).slice(0, 8),
      topInstructors: [...byInstructor.values()].sort((a, b) => b.grossUsd - a.grossUsd).slice(0, 8),
    };
  }
}
