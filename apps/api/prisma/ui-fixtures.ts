/**
 * Test data for the web UI tests (apps/web/ui-tests). Uses the API's own database settings.
 * Local databases only: refuses NODE_ENV=production and any DATABASE_URL host other than localhost or the compose
 * "postgres" service.
 *
 *   pnpm --filter @edu/api ui:fixture cart <email> <n>        → put <n> paid courses the user doesn't own in their cart
 *   pnpm --filter @edu/api ui:fixture legacy-payment <email>  → a pending order paid with a legacy method (KBZPay)
 *   pnpm --filter @edu/api ui:fixture cancel <orderId>        → close an order made by legacy-payment
 *
 * Prints one JSON line with what it created.
 */
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { randomBytes } from 'node:crypto';

const prisma = new PrismaClient();

async function user(email: string) {
  const u = await prisma.user.findUnique({ where: { email } });
  if (!u) throw new Error(`No user ${email}`);
  return u;
}

async function coursesNotOwned(userId: string, n: number) {
  const owned = await prisma.enrollment.findMany({ where: { userId }, select: { courseId: true } });
  return prisma.course.findMany({
    where: { status: 'PUBLISHED', deletedAt: null, isFree: false, id: { notIn: owned.map((o) => o.courseId) }, instructorId: { not: userId } },
    orderBy: { title: 'asc' },
    take: n,
  });
}

/** Only a database on this machine or the compose service: never a remote one. Prints nothing about the address. */
function databaseIsLocal() {
  try {
    const host = new URL(process.env.DATABASE_URL ?? '').hostname;
    return ['localhost', '127.0.0.1', '::1', '[::1]', 'postgres'].includes(host);
  } catch {
    return false;
  }
}

async function main() {
  if (process.env.NODE_ENV === 'production') throw new Error('ui-fixtures refuses to run in production');
  if (!databaseIsLocal()) throw new Error('ui-fixtures only runs against a local database (localhost or the compose "postgres" service)');
  const [cmd, arg, count] = process.argv.slice(2);

  if (cmd === 'cart') {
    const u = await user(arg!);
    const courses = await coursesNotOwned(u.id, Number(count ?? 3));
    await prisma.cartItem.deleteMany({ where: { userId: u.id } });
    await prisma.cartItem.createMany({ data: courses.map((c) => ({ userId: u.id, courseId: c.id })) });
    console.log(JSON.stringify({ cart: courses.map((c) => c.slug) }));
  } else if (cmd === 'legacy-payment') {
    const u = await user(arg!);
    const [course] = await coursesNotOwned(u.id, 1);
    if (!course) throw new Error('No course left to order');
    const price = course.priceEur;
    const fee = Math.floor(price * 0.3);
    const order = await prisma.order.create({
      data: {
        userId: u.id, status: 'PENDING', currency: 'EUR', subtotal: price, total: price,
        items: { create: { courseId: course.id, listPrice: price, finalPrice: price, commissionRateBps: 3000, platformFee: fee, instructorShare: price - fee } },
        payments: { create: { provider: 'KBZPAY', status: 'PENDING', amount: price, currency: 'EUR', idempotencyKey: randomBytes(16).toString('hex') } },
      },
      include: { payments: true },
    });
    console.log(JSON.stringify({ orderId: order.id, paymentId: order.payments[0]!.id, courseSlug: course.slug }));
  } else if (cmd === 'cancel') {
    // Only orders made by legacy-payment: a pending order whose payment is KBZPay; both rows change together or not at all.
    const [, o] = await prisma.$transaction([
      prisma.payment.updateMany({ where: { orderId: arg!, provider: 'KBZPAY', status: 'PENDING', order: { status: 'PENDING' } }, data: { status: 'CANCELLED' } }),
      prisma.order.updateMany({ where: { id: arg!, status: 'PENDING', payments: { some: { provider: 'KBZPAY' } } }, data: { status: 'CANCELLED' } }),
    ]);
    console.log(JSON.stringify({ cancelled: o.count }));
  } else {
    throw new Error('Usage: ui:fixture cart <email> <n> | legacy-payment <email> | cancel <orderId>');
  }
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
