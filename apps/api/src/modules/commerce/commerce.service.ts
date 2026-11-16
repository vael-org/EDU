import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { Currency, PaymentProvider, Prisma } from '@prisma/client';
import { randomBytes, randomUUID } from 'node:crypto';
import { CartDto, CheckoutResultDto, ErrorCode, OrderDto } from '@edu/shared';
import { AppException } from '../../common/app-exception';
import type { AuthUser } from '../../common/decorators/auth';
import { ENV, type Env } from '../../config/env';
import { isUniqueViolation, PrismaService, type Tx } from '../../infra/prisma/prisma.service';
import { StorageService } from '../../infra/storage/storage.service';
import { sniffImage } from '../account/image-sniff';
import { courseCardInclude, CoursePresenter } from '../catalog/course.presenter';
import { FulfillmentService } from './fulfillment.service';
import { GatewayRegistry } from './gateways/gateway.registry';
import { DEFAULT_COMMISSION_BPS, priceIn, splitRevenue } from './pricing';

export const orderInclude = {
  items: { include: { course: { select: { slug: true, title: true } } } },
  payments: { orderBy: { createdAt: 'desc' as const }, take: 1, include: { manualProof: { select: { status: true } } } },
  user: { select: { name: true, email: true, phone: true } },
} satisfies Prisma.OrderInclude;
type OrderRow = Prisma.OrderGetPayload<{ include: typeof orderInclude }>;

@Injectable()
export class CommerceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly presenter: CoursePresenter,
    private readonly gateways: GatewayRegistry,
    private readonly fulfillment: FulfillmentService,
    private readonly storage: StorageService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  // ------------------------------------------------------------------ cart

  async cart(userId: string): Promise<CartDto> {
    const items = await this.prisma.cartItem.findMany({
      where: { userId, course: { status: 'PUBLISHED', deletedAt: null } },
      include: { course: { include: courseCardInclude } },
      orderBy: { createdAt: 'asc' },
    });
    const cards = items.map((i) => this.presenter.card(i.course));
    return {
      items: cards,
      totals: { usd: cards.reduce((s, c) => s + c.priceUsd, 0), mmk: cards.reduce((s, c) => s + c.priceMmk, 0) },
    };
  }

  async addToCart(user: AuthUser, courseId: string): Promise<CartDto> {
    const course = await this.purchasableCourse(user, courseId);
    if (course.isFree) throw new AppException(ErrorCode.BAD_REQUEST, HttpStatus.BAD_REQUEST, 'Free courses are enrolled directly');
    await this.prisma.cartItem.upsert({
      where: { userId_courseId: { userId: user.id, courseId } },
      update: {},
      create: { userId: user.id, courseId },
    });
    return this.cart(user.id);
  }

  async removeFromCart(userId: string, courseId: string): Promise<CartDto> {
    await this.prisma.cartItem.deleteMany({ where: { userId, courseId } });
    return this.cart(userId);
  }

  async enrollFree(user: AuthUser, courseId: string) {
    const course = await this.purchasableCourse(user, courseId);
    if (!course.isFree) throw new AppException(ErrorCode.BAD_REQUEST, HttpStatus.BAD_REQUEST, 'This course is not free');
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.enrollment.create({ data: { userId: user.id, courseId, source: 'FREE' } });
        await tx.course.update({ where: { id: courseId }, data: { enrollmentCount: { increment: 1 } } });
      });
    } catch (e) {
      if (!isUniqueViolation(e)) throw e;
      // An enrolment row already exists. Success only if it is active (a second request at the same moment as
      // the first); a refunded or revoked one is not an enrolment, so the conflict stands.
      const existing = await this.prisma.enrollment.findUnique({ where: { userId_courseId: { userId: user.id, courseId } } });
      if (existing?.status !== 'ACTIVE') throw e;
    }
    return { enrolled: true, slug: course.slug };
  }

  // -------------------------------------------------------------- checkout

  async checkout(user: AuthUser, input: { currency: Currency; provider: PaymentProvider; courseIds?: string[] }): Promise<CheckoutResultDto> {
    const ids = input.courseIds ?? (await this.prisma.cartItem.findMany({ where: { userId: user.id }, select: { courseId: true } })).map((c) => c.courseId);
    if (ids.length === 0) throw new AppException(ErrorCode.CART_EMPTY, HttpStatus.BAD_REQUEST, 'Your cart is empty');

    const gateway = this.gateways.get(input.provider);
    const { order, payment } = await this.prisma.$transaction(async (tx) => {
      // The buyer lock comes first, as in fulfil and fail, and everything below is read under it: checkouts
      // for one buyer run one at a time (a double click), and a payment that completes meanwhile is seen.
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${user.id} FOR UPDATE`;
      const [courses, enrolled, awaiting] = await Promise.all([
        tx.course.findMany({
          where: { id: { in: ids }, status: 'PUBLISHED', deletedAt: null, isFree: false, instructorId: { not: user.id } },
          include: { instructor: { select: { instructorProfile: { select: { commissionRateBps: true } } } } },
        }),
        tx.enrollment.findMany({ where: { userId: user.id, courseId: { in: ids }, status: 'ACTIVE' }, select: { courseId: true } }),
        // A transfer receipt already sent for a course means the buyer has paid for it: leave it out.
        tx.orderItem.findMany({ where: { courseId: { in: ids }, order: { userId: user.id, status: 'AWAITING_APPROVAL' } }, select: { courseId: true } }),
      ]);
      const owned = new Set(enrolled.map((e) => e.courseId));
      const inReview = new Set(awaiting.map((i) => i.courseId));
      const buyable = courses.filter((c) => !owned.has(c.id) && !inReview.has(c.id));
      if (buyable.length === 0 && inReview.size > 0) {
        throw new AppException(ErrorCode.ORDER_AWAITING_APPROVAL, HttpStatus.CONFLICT, 'A transfer receipt for this course is awaiting approval');
      }
      if (buyable.length === 0) throw new AppException(ErrorCode.CART_EMPTY, HttpStatus.BAD_REQUEST, 'Nothing to buy');

      const defaultBps = await this.defaultCommissionBps(tx);
      const lines = buyable.map((c) => {
        const price = priceIn(c, input.currency);
        const bps = c.instructor.instructorProfile?.commissionRateBps ?? defaultBps;
        return { courseId: c.id, listPrice: price, finalPrice: price, commissionRateBps: bps, ...splitRevenue(price, bps) };
      });
      const total = lines.reduce((s, l) => s + l.finalPrice, 0);
      const fx = await tx.exchangeRate.findFirst({ where: { base: 'USD', quote: 'MMK' }, orderBy: { effectiveAt: 'desc' } });

      // This order replaces the buyer's earlier unpaid card/wallet orders for any of these courses (e.g.
      // switching payment method). The whole earlier order is cancelled, even if it had other courses too.
      // Bank-transfer orders are never replaced: the buyer may already have sent the money and still
      // upload the receipt; if both end up paid, fulfilment books one earning and a refund request.
      const earlier = await tx.order.findMany({
        where: {
          userId: user.id,
          status: 'PENDING',
          items: { some: { courseId: { in: buyable.map((c) => c.id) } } },
          payments: { none: { provider: 'BANK_TRANSFER' } },
        },
        select: { id: true },
      });
      const order = await tx.order.create({
        data: { userId: user.id, currency: input.currency, subtotal: total, total, fxRateUsdMmk: fx?.rate, items: { create: lines } },
      });
      if (earlier.length > 0) {
        const replacedIds = earlier.map((o) => o.id);
        await tx.order.updateMany({ where: { id: { in: replacedIds } }, data: { status: 'CANCELLED' } });
        await tx.payment.updateMany({ where: { orderId: { in: replacedIds }, status: { in: ['CREATED', 'PENDING'] } }, data: { status: 'CANCELLED' } });
        await tx.auditLog.createMany({
          data: replacedIds.map((id) => ({ actorId: user.id, action: 'order.replaced', targetType: 'Order', targetId: id, metadata: { replacedBy: order.id } })),
        });
      }
      const payment = await tx.payment.create({
        data: { orderId: order.id, provider: input.provider, amount: total, currency: input.currency, idempotencyKey: randomUUID(), status: 'PENDING' },
      });
      return { order, payment };
    });

    const session = await gateway.createSession(payment);
    if (session.providerRef) await this.prisma.payment.update({ where: { id: payment.id }, data: { providerRef: session.providerRef } });
    return { orderId: order.id, paymentId: payment.id, status: order.status, next: session.next };
  }

  // -------------------------------------------------------------- payments

  /** Demo-only: plays the role of the provider's webhook for simulated gateways. */
  async simulate(user: AuthUser, paymentId: string, outcome: 'success' | 'fail') {
    if (!this.env.PAYMENTS_SIMULATED) throw AppException.notFound('Payment');
    const payment = await this.ownPayment(user, paymentId);
    if (payment.provider === 'BANK_TRANSFER') throw new AppException(ErrorCode.BAD_REQUEST, HttpStatus.BAD_REQUEST, 'Bank transfers are approved by an admin');

    // Same shape as real webhook handling: record the event once, then act idempotently.
    const eventId = `${payment.providerRef}:${outcome}`;
    const recorded = await this.prisma.paymentWebhookEvent.createMany({
      data: [{ provider: payment.provider, eventId, type: `payment.${outcome}`, payload: { paymentId, simulated: true } }],
      skipDuplicates: true,
    });
    if (recorded.count > 0) {
      if (outcome === 'success') await this.fulfillment.fulfill(payment.id);
      else if (payment.status !== 'SUCCEEDED') await this.fulfillment.fail(payment.id, 'Declined (simulated)');
      await this.prisma.paymentWebhookEvent.update({ where: { provider_eventId: { provider: payment.provider, eventId } }, data: { processedAt: new Date() } });
    }
    return this.order(user, payment.orderId);
  }

  async uploadProof(user: AuthUser, paymentId: string, file: Express.Multer.File | undefined, body: { transferRef: string; bankName?: string }) {
    const payment = await this.ownPayment(user, paymentId);
    if (payment.provider !== 'BANK_TRANSFER' || payment.status === 'SUCCEEDED') {
      throw new AppException(ErrorCode.PAYMENT_NOT_PENDING, HttpStatus.CONFLICT, 'This payment does not accept a transfer receipt');
    }
    const kind = file?.buffer && sniffImage(file.buffer);
    if (!file || !kind) throw new AppException(ErrorCode.INVALID_FILE, HttpStatus.BAD_REQUEST, 'Upload a JPEG, PNG or WebP screenshot');
    const key = `payment-proofs/${payment.id}/${randomBytes(12).toString('hex')}.${kind.ext}`;
    await this.storage.putObject(key, file.buffer, kind.mime);

    await this.prisma.$transaction([
      this.prisma.manualPaymentProof.upsert({
        where: { paymentId },
        update: { imageKey: key, transferRef: body.transferRef, bankName: body.bankName ?? null, status: 'PENDING', reviewedAt: null, reviewedById: null, note: null },
        create: { paymentId, imageKey: key, transferRef: body.transferRef, bankName: body.bankName ?? null },
      }),
      this.prisma.payment.update({ where: { id: paymentId }, data: { status: 'PENDING' } }),
      this.prisma.order.update({ where: { id: payment.orderId }, data: { status: 'AWAITING_APPROVAL' } }),
    ]);
    return this.order(user, payment.orderId);
  }

  // ---------------------------------------------------------------- orders

  async orders(userId: string): Promise<OrderDto[]> {
    const rows = await this.prisma.order.findMany({ where: { userId }, include: orderInclude, orderBy: { createdAt: 'desc' } });
    return rows.map(toOrderDto);
  }

  async order(user: AuthUser, orderId: string): Promise<OrderDto> {
    const o = await this.prisma.order.findUnique({ where: { id: orderId }, include: orderInclude });
    if (!o || (o.userId !== user.id && user.role !== 'ADMIN')) throw AppException.notFound('Order');
    return toOrderDto(o);
  }

  async paymentForOrder(user: AuthUser, paymentId: string) {
    const p = await this.ownPayment(user, paymentId);
    return { id: p.id, provider: p.provider, status: p.status, amount: p.amount, currency: p.currency, providerRef: p.providerRef, order: await this.order(user, p.orderId) };
  }

  // --------------------------------------------------------------- helpers

  private async purchasableCourse(user: AuthUser, courseId: string) {
    const course = await this.prisma.course.findFirst({ where: { id: courseId, status: 'PUBLISHED', deletedAt: null } });
    if (!course) throw new AppException(ErrorCode.COURSE_NOT_AVAILABLE, HttpStatus.NOT_FOUND, 'Course not available');
    if (course.instructorId === user.id) throw new AppException(ErrorCode.BAD_REQUEST, HttpStatus.BAD_REQUEST, 'You teach this course');
    const enrolled = await this.prisma.enrollment.findUnique({ where: { userId_courseId: { userId: user.id, courseId } } });
    if (enrolled?.status === 'ACTIVE') throw new AppException(ErrorCode.ALREADY_ENROLLED, HttpStatus.CONFLICT, 'Already enrolled');
    return course;
  }

  private async ownPayment(user: AuthUser, paymentId: string) {
    const p = await this.prisma.payment.findUnique({ where: { id: paymentId }, include: { order: { select: { userId: true } } } });
    if (!p || p.order.userId !== user.id) throw AppException.notFound('Payment');
    return p;
  }

  private async defaultCommissionBps(tx: Tx = this.prisma) {
    const s = await tx.platformSetting.findUnique({ where: { key: 'default_commission_bps' } });
    return typeof s?.value === 'number' ? s.value : DEFAULT_COMMISSION_BPS;
  }
}

export function toOrderDto(o: OrderRow): OrderDto {
  const p = o.payments[0];
  return {
    id: o.id,
    status: o.status,
    currency: o.currency,
    subtotal: o.subtotal,
    discount: o.discount,
    total: o.total,
    invoiceNumber: o.invoiceNumber,
    paidAt: o.paidAt?.toISOString() ?? null,
    createdAt: o.createdAt.toISOString(),
    items: o.items.map((i) => ({ courseId: i.courseId, slug: i.course.slug, title: i.course.title, price: i.finalPrice })),
    payment: p ? { id: p.id, provider: p.provider, status: p.status, proofStatus: p.manualProof?.status ?? null } : null,
    buyer: o.user,
  };
}
