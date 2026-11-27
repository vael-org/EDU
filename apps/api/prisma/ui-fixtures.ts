/**
 * Test data for the web UI tests (apps/web/ui-tests). Uses the API's own database settings.
 * Local databases only: refuses NODE_ENV=production and any DATABASE_URL host other than localhost or the compose
 * "postgres" service.
 *
 *   pnpm --filter @edu/api ui:fixture cart <email> <n>        → put <n> paid courses the user doesn't own in their cart
 *   pnpm --filter @edu/api ui:fixture legacy-payment <email>  → a pending order paid with a legacy method (KBZPay)
 *   pnpm --filter @edu/api ui:fixture cancel <orderId>        → close an order made by legacy-payment
 *   pnpm --filter @edu/api ui:fixture user <role>             → a fresh verified account (LEARNER or INSTRUCTOR), demo password
 *   pnpm --filter @edu/api ui:fixture pending-application     → a fresh learner whose complete application waits for review
 *   pnpm --filter @edu/api ui:fixture demo-files <email>      → a placeholder photo and a sample CV on that user's application
 *                                                               (local storage only; for the demo applicants the seed can't give files)
 *
 * Prints one JSON line with what it created.
 */
import 'dotenv/config';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { PrismaClient } from '@prisma/client';
import { deflateSync } from 'node:zlib';
import * as argon2 from 'argon2';
import { randomBytes } from 'node:crypto';

const prisma = new PrismaClient();

/** A plain one-colour PNG (a placeholder, clearly not a person). */
function placeholderPng(size: number, [r, g, b]: number[]) {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf: Buffer) => {
    let c = 0xffffffff;
    for (const x of buf) c = crcTable[(c ^ x) & 0xff]! ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const c = Buffer.alloc(4);
    c.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, c]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr.set([8, 2, 0, 0, 0], 8);
  const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: size }, () => [r!, g!, b!]).flat())]);
  const raw = Buffer.concat(Array.from({ length: size }, () => row));
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

/** A one-page PDF with one line of text. */
function samplePdf(text: string) {
  const safe = text.replace(/[()\\]/g, '');
  const stream = `BT /F1 18 Tf 60 760 Td (${safe}) Tj ET`;
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  objs.forEach((o, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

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
  } else if (cmd === 'user' || cmd === 'pending-application') {
    // Fresh accounts, so the tests never change the demo people (Pieter, John, …) that a client demo shows.
    const role = cmd === 'user' && arg === 'INSTRUCTOR' ? 'INSTRUCTOR' : 'LEARNER';
    const tag = randomBytes(4).toString('hex');
    const email = `ui-${role.toLowerCase()}-${tag}@test.local`;
    const passwordHash = await argon2.hash('Password123', { type: argon2.argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1 });
    const u = await prisma.user.create({ data: { name: `UI test ${tag}`, email, emailVerifiedAt: new Date(), role, passwordHash, locale: 'EN' } });
    if (cmd === 'pending-application') {
      const category = await prisma.category.findFirst({ orderBy: { position: 'asc' } });
      await prisma.instructorProfile.create({
        data: {
          userId: u.id, status: 'PENDING', reference: `APP-9${tag.slice(0, 5).replace(/\D/g, '0').padEnd(5, '0')}`, submittedAt: new Date(),
          application: {
            firstName: 'UI', lastName: `Test ${tag}`, email, country: 'NL', displayName: `UI Lecturer ${tag}`, headline: 'Test lecturer (UI test)',
            bio: Array.from({ length: 55 }, (_, i) => `word${i}`).join(' '), languages: ['EN'], portfolioMode: 'LINK', portfolioLinks: ['https://example.com/ui'],
            years: 3, categoryId: category?.id, teachLanguage: 'EN', expertise: ['Testing'], teachingLevel: 'SOME', courseTitle: 'UI test course',
            sampleMode: 'LINK', sampleLink: 'https://example.com/ui-sample', trader: 'PRIVATE', acceptTerms: true, acceptPrivacy: true, confirmTrue: true,
          },
        },
      });
    }
    console.log(JSON.stringify({ id: u.id, email }));
  } else if (cmd === 'demo-files') {
    const u = await user(arg!);
    const endpoint = process.env.S3_ENDPOINT ?? '';
    if (!['localhost', '127.0.0.1', 's3'].includes(new URL(endpoint).hostname)) throw new Error('demo-files only writes to local storage');
    const s3 = new S3Client({
      endpoint,
      region: process.env.S3_REGION ?? 'auto',
      forcePathStyle: process.env.S3_FORCE_PATH_STYLE === 'true',
      credentials: { accessKeyId: process.env.S3_ACCESS_KEY_ID ?? '', secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? '' },
    });
    const files = [
      // Application files are all private until approval (the API copies portfolio files to the public bucket then).
      { kind: 'PHOTO' as const, bucket: process.env.S3_PRIVATE_BUCKET ?? 'edu-private', ext: 'png', mime: 'image/png', name: 'sample-photo.png', body: placeholderPng(400, [199, 210, 254]) },
      { kind: 'CV' as const, bucket: process.env.S3_PRIVATE_BUCKET ?? 'edu-private', ext: 'pdf', mime: 'application/pdf', name: 'sample-cv.pdf', body: samplePdf(`Sample CV - ${u.name} (sample document, not a real CV)`) },
    ];
    for (const f of files) {
      const old = await prisma.instructorFile.findMany({ where: { userId: u.id, kind: f.kind } });
      const key = `instructor-applications/${u.id}/${f.kind.toLowerCase()}-${randomBytes(12).toString('hex')}.${f.ext}`;
      await s3.send(new PutObjectCommand({ Bucket: f.bucket, Key: key, Body: f.body, ContentType: f.mime }));
      await prisma.instructorFile.create({ data: { userId: u.id, kind: f.kind, key, mime: f.mime, size: f.body.length, name: f.name } });
      await prisma.instructorFile.deleteMany({ where: { id: { in: old.map((o) => o.id) } } });
    }
    console.log(JSON.stringify({ user: u.email, files: files.map((f) => f.name) }));
  } else {
    throw new Error('Usage: ui:fixture cart <email> <n> | legacy-payment <email> | cancel <orderId> | user <LEARNER|INSTRUCTOR> | pending-application | demo-files <email>');
  }
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
