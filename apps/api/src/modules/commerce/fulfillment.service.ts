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

      for (const item of order.items) {
        const existing = await tx.enrollment.findUnique({ where: { userId_courseId: { userId: order.userId, courseId: item.courseId } } });
        if (!existing) {
          await tx.enrollment.create({ data: { userId: order.userId, courseId: item.courseId, source: 'PURCHASE', orderItemId: item.id } });
          await tx.course.update({ where: { id: item.courseId }, data: { enrollmentCount: { increment: 1 } } });
        } else if (existing.status !== 'ACTIVE') {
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
      }
      await tx.cartItem.deleteMany({ where: { userId: order.userId, courseId: { in: order.items.map((i) => i.courseId) } } });
      await this.notifications.notify(
        order.userId,
        'PAYMENT',
        'Payment received',
        `You're enrolled in ${order.items.map((i) => i.course.title).join(', ')}.`,
        { orderId: order.id },
        tx,
      );
      this.logger.log(`Order ${order.id} fulfilled via ${payment.provider}`);
      return 'fulfilled';
    });
  }

  async fail(paymentId: string, reason: string, tx: Tx = this.prisma) {
    const payment = await tx.payment.findUniqueOrThrow({ where: { id: paymentId } });
    if (payment.status === 'SUCCEEDED') return;
    await tx.payment.update({ where: { id: paymentId }, data: { status: 'FAILED', failureReason: reason } });
    await tx.order.update({ where: { id: payment.orderId }, data: { status: 'FAILED' } });
  }

  private async refundWindowDays(tx: Tx) {
    const s = await tx.platformSetting.findUnique({ where: { key: 'refund_window_days' } });
    return typeof s?.value === 'number' ? s.value : DEFAULT_REFUND_WINDOW_DAYS;
  }
}
