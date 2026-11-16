import { Injectable, Logger } from '@nestjs/common';
import { PrismaService, type Tx } from '../../infra/prisma/prisma.service';
import { InAppNotifications } from '../notifications/notifications.service';
import { DEFAULT_REFUND_WINDOW_DAYS } from './pricing';

/**
 * Turns a successful payment into enrollments + instructor earnings.
 * Idempotent: the payment row is locked and re-checked, so a webhook delivered twice,
 * a polling fallback and an admin approval racing each other enroll exactly once.
 */
@Injectable()
export class FulfillmentService {
  private readonly logger = new Logger(FulfillmentService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: InAppNotifications,
  ) {}

  async fulfill(paymentId: string): Promise<'fulfilled' | 'already'> {
    return this.prisma.$transaction(async (tx) => {
      // Lock order, the same everywhere a buyer's orders and payments change (fulfil, fail, checkout):
      // the buyer first, then the payment. Fulfilments for one buyer run one at a time, so two payments
      // for the same course (two unpaid orders both paid) can't both see "not enrolled yet".
      await this.lockBuyerOf(tx, paymentId);
      await tx.$queryRaw`SELECT id FROM "Payment" WHERE id = ${paymentId} FOR UPDATE`;
      const payment = await tx.payment.findUniqueOrThrow({
        where: { id: paymentId },
        include: { order: { include: { items: { include: { course: { select: { instructorId: true, title: true } } } } } } },
      });
      if (payment.status === 'SUCCEEDED') return 'already';

      const now = new Date();
      const refundWindow = await this.refundWindowDays(tx);
      const order = payment.order;

      await tx.payment.update({ where: { id: payment.id }, data: { status: 'SUCCEEDED' } });
      await tx.order.update({
        where: { id: order.id },
        data: { status: 'PAID', paidAt: now, invoiceNumber: `INV-${now.getFullYear()}-${order.id.slice(-8).toUpperCase()}` },
      });

      const enrolledIn: string[] = [];
      for (const item of order.items) {
        const existing = await tx.enrollment.findUnique({ where: { userId_courseId: { userId: order.userId, courseId: item.courseId } } });
        if (existing?.status === 'ACTIVE') {
          // Already bought: the money was taken, but nothing was sold. No earning; record it for a refund.
          await tx.refund.create({
            data: {
              orderId: order.id,
              orderItemId: item.id,
              requestedById: order.userId,
              reason: 'Duplicate purchase: already enrolled',
              amount: item.finalPrice,
              currency: order.currency,
            },
          });
          // A system event with no actor, so not through AuditService (admin actions, actor required).
          await tx.auditLog.create({
            data: { actorId: null, action: 'payment.duplicate', targetType: 'OrderItem', targetId: item.id, metadata: { paymentId: payment.id, courseId: item.courseId } },
          });
          this.logger.warn(`Order ${order.id}: course ${item.courseId} already owned; refund requested for item ${item.id}`);
          continue;
        }
        if (!existing) {
          await tx.enrollment.create({ data: { userId: order.userId, courseId: item.courseId, source: 'PURCHASE', orderItemId: item.id } });
          await tx.course.update({ where: { id: item.courseId }, data: { enrollmentCount: { increment: 1 } } });
        } else {
          await tx.enrollment.update({ where: { id: existing.id }, data: { status: 'ACTIVE', orderItemId: item.id } });
        }
        await tx.instructorEarning.create({
          data: {
            instructorId: item.course.instructorId,
            orderItemId: item.id,
            amount: item.instructorShare,
            currency: order.currency,
            availableAt: new Date(now.getTime() + refundWindow * 86_400_000),
          },
        });
        enrolledIn.push(item.course.title);
      }
      await tx.cartItem.deleteMany({ where: { userId: order.userId, courseId: { in: order.items.map((i) => i.courseId) } } });
      if (enrolledIn.length > 0) {
        await this.notifications.notify(order.userId, 'PAYMENT', 'Payment received', `You're enrolled in ${enrolledIn.join(', ')}.`, { orderId: order.id }, tx);
      }
      this.logger.log(`Order ${order.id} fulfilled via ${payment.provider}`);
      return 'fulfilled';
    });
  }

  async fail(paymentId: string, reason: string) {
    await this.prisma.$transaction(async (tx) => {
      await this.lockBuyerOf(tx, paymentId);
      const payment = await tx.payment.findUniqueOrThrow({ where: { id: paymentId }, include: { order: { select: { status: true } } } });
      // A replaced (cancelled) order stays "replaced"; a decline for it changes nothing.
      if (payment.status === 'SUCCEEDED' || payment.order.status === 'CANCELLED') return;
      await tx.payment.update({ where: { id: paymentId }, data: { status: 'FAILED', failureReason: reason } });
      await tx.order.update({ where: { id: payment.orderId }, data: { status: 'FAILED' } });
    });
  }

  /** Locks the buyer's User row: the first lock wherever a buyer's orders or payments change. */
  private async lockBuyerOf(tx: Tx, paymentId: string) {
    const { order } = await tx.payment.findUniqueOrThrow({ where: { id: paymentId }, select: { order: { select: { userId: true } } } });
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${order.userId} FOR UPDATE`;
  }

  private async refundWindowDays(tx: Tx) {
    const s = await tx.platformSetting.findUnique({ where: { key: 'refund_window_days' } });
    return typeof s?.value === 'number' ? s.value : DEFAULT_REFUND_WINDOW_DAYS;
  }
}
