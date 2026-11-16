import { createTestApp, createUser, login, resetDb, TestContext } from './helpers';

const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a4f00000000049454e44ae426082', 'hex');
const VIDEO = 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8';

async function seedCourse(ctx: TestContext, instructorId: string, opts: { free?: boolean; slug?: string } = {}) {
  const category = await ctx.prisma.category.upsert({ where: { slug: 'dev' }, update: {}, create: { slug: 'dev', nameEn: 'Dev', nameMy: 'Dev' } });
  const video = await ctx.prisma.videoAsset.create({ data: { uploaderId: instructorId, sourceKey: VIDEO, hlsMasterKey: VIDEO, status: 'READY' } });
  return ctx.prisma.course.create({
    data: {
      slug: opts.slug ?? `course-${Math.random().toString(36).slice(2, 8)}`,
      title: 'TypeScript in Practice',
      description: 'A practical course.',
      instructorId,
      categoryId: category.id,
      status: 'PUBLISHED',
      publishedAt: new Date(),
      isFree: !!opts.free,
      priceUsd: opts.free ? 0 : 2000,
      priceMmk: opts.free ? 0 : 90000,
      lessonCount: 2,
      sections: {
        create: {
          title: 'Basics',
          position: 0,
          lessons: {
            create: [
              { title: 'Intro video', type: 'VIDEO', position: 0, durationSec: 100, videoId: video.id },
              {
                title: 'Check',
                type: 'QUIZ',
                position: 1,
                quiz: {
                  create: {
                    passingScore: 100,
                    questions: { create: { type: 'SINGLE_CHOICE', prompt: '2+2?', position: 0, options: { create: [{ text: '4', isCorrect: true, position: 0 }, { text: '5', position: 1 }] } } },
                  },
                },
              },
            ],
          },
        },
      },
    },
    include: { sections: { include: { lessons: { include: { quiz: { include: { questions: { include: { options: true } } } } } } } } },
  });
}

describe('Demo flows (e2e)', () => {
  let ctx: TestContext;
  beforeAll(async () => (ctx = await createTestApp()));
  afterAll(async () => ctx.close());
  beforeEach(async () => resetDb(ctx));

  /** Plays a video like the web player: a progress report every 15 s of real time. Time passing is
   *  simulated by moving the progress row's last update back 15 s before each report. */
  const watch = async (auth: Record<string, string>, lessonId: string, from: number, to: number, durationSec = 100) => {
    let last: { status: number; body: unknown } | undefined;
    for (let pos = from; pos <= to; pos += 15) {
      await ctx.prisma.lessonProgress.updateMany({ where: { lessonId }, data: { updatedAt: new Date(Date.now() - 15_000) } });
      last = await ctx.http().post(`/v1/lessons/${lessonId}/progress`).set(auth).send({ positionSec: pos, durationSec });
    }
    return last!;
  };

  const setup = async () => {
    const instructor = await createUser(ctx, { email: 'teach@test.local', role: 'INSTRUCTOR', name: 'Teacher' });
    await createUser(ctx, { email: 'learn@test.local', name: 'Learner' });
    await createUser(ctx, { email: 'boss@test.local', role: 'ADMIN' });
    await ctx.prisma.exchangeRate.create({ data: { base: 'USD', quote: 'MMK', rate: 4500, source: 'test' } });
    const course = await seedCourse(ctx, instructor.id);
    return { instructor, course, learner: await login(ctx, 'learn@test.local') };
  };

  describe('catalog', () => {
    it('lists, filters and shows course detail with viewer state', async () => {
      const { course, learner } = await setup();
      const list = await ctx.http().get('/v1/courses?q=typescript&price=paid');
      expect(list.body.total).toBe(1);
      expect(list.body.items[0]).toMatchObject({ slug: course.slug, priceUsd: 2000, instructor: { name: 'Teacher' } });
      expect((await ctx.http().get('/v1/courses?price=free')).body.total).toBe(0);

      const detail = await ctx.http().get(`/v1/courses/${course.slug}`).set(learner.auth);
      expect(detail.body.sections[0].lessons).toHaveLength(2);
      expect(detail.body.viewer).toMatchObject({ enrolled: false, inCart: false, isOwner: false });
    });

    it('hides unpublished courses from the public but not from their instructor', async () => {
      const { course } = await setup();
      await ctx.prisma.course.update({ where: { id: course.id }, data: { status: 'DRAFT' } });
      expect((await ctx.http().get(`/v1/courses/${course.slug}`)).status).toBe(404);
      const teacher = await login(ctx, 'teach@test.local');
      expect((await ctx.http().get(`/v1/courses/${course.slug}`).set(teacher.auth)).body.viewer.isOwner).toBe(true);
    });
  });

  describe('checkout → enrollment', () => {
    it('card payment: cart → checkout → simulated success → enrolled, earnings booked, idempotent', async () => {
      const { course, learner, instructor } = await setup();
      const cart = await ctx.http().post('/v1/cart').set(learner.auth).send({ courseId: course.id });
      expect(cart.body.totals).toEqual({ usd: 2000, mmk: 90000 });

      const co = await ctx.http().post('/v1/checkout').set(learner.auth).send({ currency: 'MMK', provider: 'KBZPAY' });
      expect(co.status).toBe(201);
      expect(co.body.next).toBe('pay');

      // lessons are locked until paid
      const lessonId = course.sections[0]!.lessons[0]!.id;
      expect((await ctx.http().get(`/v1/lessons/${lessonId}`).set(learner.auth)).body.error.code).toBe('NOT_ENROLLED');

      const paid = await ctx.http().post(`/v1/payments/${co.body.paymentId}/simulate`).set(learner.auth).send({ outcome: 'success' });
      expect(paid.body).toMatchObject({ status: 'PAID', total: 90000, currency: 'MMK' });
      expect(paid.body.invoiceNumber).toMatch(/^INV-\d{4}-/);

      // a duplicate "webhook" changes nothing
      await ctx.http().post(`/v1/payments/${co.body.paymentId}/simulate`).set(learner.auth).send({ outcome: 'success' });
      expect(await ctx.prisma.enrollment.count()).toBe(1);
      const earnings = await ctx.prisma.instructorEarning.findMany();
      expect(earnings).toHaveLength(1);
      expect(earnings[0]).toMatchObject({ instructorId: instructor.id, amount: 63000, currency: 'MMK', status: 'PENDING' });
      expect((await ctx.prisma.course.findUniqueOrThrow({ where: { id: course.id } })).enrollmentCount).toBe(1);

      expect((await ctx.http().get('/v1/cart').set(learner.auth)).body.items).toHaveLength(0);
      expect((await ctx.http().get(`/v1/lessons/${lessonId}`).set(learner.auth)).body.video.url).toBe(VIDEO);
      expect((await ctx.http().get('/v1/me/courses').set(learner.auth)).body).toHaveLength(1);
      expect((await ctx.http().post('/v1/cart').set(learner.auth).send({ courseId: course.id })).body.error.code).toBe('ALREADY_ENROLLED');
    });

    it('a declined payment does not enroll', async () => {
      const { course, learner } = await setup();
      const co = await ctx.http().post('/v1/checkout').set(learner.auth).send({ currency: 'USD', provider: 'STRIPE', courseIds: [course.id] });
      const res = await ctx.http().post(`/v1/payments/${co.body.paymentId}/simulate`).set(learner.auth).send({ outcome: 'fail' });
      expect(res.body.status).toBe('FAILED');
      expect(await ctx.prisma.enrollment.count()).toBe(0);
    });

    it('bank transfer: receipt upload → admin approval → enrolled', async () => {
      const { course, learner } = await setup();
      const co = await ctx.http().post('/v1/checkout').set(learner.auth).send({ currency: 'MMK', provider: 'BANK_TRANSFER', courseIds: [course.id] });
      expect(co.body.next).toBe('upload_proof');
      // bank transfers can't be self-confirmed
      expect((await ctx.http().post(`/v1/payments/${co.body.paymentId}/simulate`).set(learner.auth).send({ outcome: 'success' })).status).toBe(400);

      const proof = await ctx.http().post(`/v1/payments/${co.body.paymentId}/proof`).set(learner.auth)
        .field('transferRef', 'KBZ-123456').field('bankName', 'KBZ Bank')
        .attach('file', PNG, { filename: 'receipt.png', contentType: 'image/png' });
      expect(proof.body.status).toBe('AWAITING_APPROVAL');

      const admin = await login(ctx, 'boss@test.local');
      const pending = await ctx.http().get('/v1/admin/payments/pending').set(admin.auth);
      expect(pending.body).toHaveLength(1);
      expect(pending.body[0]).toMatchObject({ transferRef: 'KBZ-123456', order: { total: 90000 } });
      await ctx.http().post(`/v1/admin/payment-proofs/${pending.body[0].id}/approve`).set(admin.auth).send({});
      expect(await ctx.prisma.enrollment.count({ where: { courseId: course.id } })).toBe(1);
      expect(await ctx.prisma.auditLog.count({ where: { action: 'payment.manual_approve' } })).toBe(1);
    });

    it('paying twice for one course books one earning and a refund request', async () => {
      const { course, learner } = await setup();
      const first = await ctx.http().post('/v1/checkout').set(learner.auth).send({ currency: 'MMK', provider: 'KBZPAY', courseIds: [course.id] });
      const second = await ctx.http().post('/v1/checkout').set(learner.auth).send({ currency: 'MMK', provider: 'KBZPAY', courseIds: [course.id] });
      // Both orders end up paid (if a later checkout replaced the first one, the provider can still confirm
      // money taken for it): the first payment enrolls; the second then finds the course already owned.
      await ctx.http().post(`/v1/payments/${first.body.paymentId}/simulate`).set(learner.auth).send({ outcome: 'success' });
      const paidAgain = await ctx.http().post(`/v1/payments/${second.body.paymentId}/simulate`).set(learner.auth).send({ outcome: 'success' });
      expect(paidAgain.status).toBe(200);

      expect(await ctx.prisma.enrollment.count()).toBe(1);
      expect((await ctx.prisma.course.findUniqueOrThrow({ where: { id: course.id } })).enrollmentCount).toBe(1);
      expect(await ctx.prisma.instructorEarning.count()).toBe(1);
      const secondItem = await ctx.prisma.orderItem.findFirstOrThrow({ where: { orderId: second.body.orderId } });
      const refunds = await ctx.prisma.refund.findMany();
      expect(refunds).toHaveLength(1);
      expect(refunds[0]).toMatchObject({ orderId: second.body.orderId, orderItemId: secondItem.id, amount: secondItem.finalPrice, currency: 'MMK', status: 'REQUESTED' });
      expect(await ctx.prisma.payment.count({ where: { status: 'SUCCEEDED' } })).toBe(2);
      expect(await ctx.prisma.auditLog.count({ where: { action: 'payment.duplicate', targetId: secondItem.id } })).toBe(1);
      // only the payment that enrolled tells the learner "You're enrolled in …"
      expect(await ctx.prisma.notification.count({ where: { type: 'PAYMENT', title: 'Payment received' } })).toBe(1);
    });

    it('two payments for one course fulfilled at the same moment: no error, one enrollment and one earning', async () => {
      const { course, learner } = await setup();
      const a = await ctx.http().post('/v1/checkout').set(learner.auth).send({ currency: 'MMK', provider: 'KBZPAY', courseIds: [course.id] });
      const b = await ctx.http().post('/v1/checkout').set(learner.auth).send({ currency: 'MMK', provider: 'KBZPAY', courseIds: [course.id] });
      const results = await Promise.all([a, b].map((co) => ctx.http().post(`/v1/payments/${co.body.paymentId}/simulate`).set(learner.auth).send({ outcome: 'success' })));
      expect(results.map((r) => r.status)).toEqual([200, 200]);
      expect(await ctx.prisma.enrollment.count()).toBe(1);
      expect(await ctx.prisma.instructorEarning.count()).toBe(1);
      expect(await ctx.prisma.refund.count()).toBe(1);
    });

    it('free courses enroll directly; instructors cannot buy their own course', async () => {
      const { instructor, learner } = await setup();
      const free = await seedCourse(ctx, instructor.id, { free: true });
      expect((await ctx.http().post(`/v1/courses/${free.id}/enroll`).set(learner.auth)).body.enrolled).toBe(true);
      expect((await ctx.http().post(`/v1/courses/${free.id}/enroll`).set(learner.auth)).body.error.code).toBe('ALREADY_ENROLLED');
      const teacher = await login(ctx, 'teach@test.local');
      const paid = await seedCourse(ctx, instructor.id);
      expect((await ctx.http().post('/v1/cart').set(teacher.auth).send({ courseId: paid.id })).status).toBe(400);
    });

    it('a new checkout cancels the older unpaid order for the same course, and only that one', async () => {
      const { instructor, course, learner } = await setup();
      const otherCourse = await seedCourse(ctx, instructor.id);
      await createUser(ctx, { email: 'learn2@test.local' });
      const learner2 = await login(ctx, 'learn2@test.local');
      const theirs = await ctx.http().post('/v1/checkout').set(learner2.auth).send({ currency: 'MMK', provider: 'KBZPAY', courseIds: [course.id] });
      const other = await ctx.http().post('/v1/checkout').set(learner.auth).send({ currency: 'MMK', provider: 'KBZPAY', courseIds: [otherCourse.id] });

      const first = await ctx.http().post('/v1/checkout').set(learner.auth).send({ currency: 'MMK', provider: 'KBZPAY', courseIds: [course.id] });
      const second = await ctx.http().post('/v1/checkout').set(learner.auth).send({ currency: 'USD', provider: 'STRIPE', courseIds: [course.id] });
      expect(second.status).toBe(201);

      const status = async (orderId: string) => {
        const o = await ctx.prisma.order.findUniqueOrThrow({ where: { id: orderId }, include: { payments: true } });
        return [o.status, o.payments.map((p) => p.status)];
      };
      expect(await status(first.body.orderId)).toEqual(['CANCELLED', ['CANCELLED']]);
      expect(await status(second.body.orderId)).toEqual(['PENDING', ['PENDING']]);
      expect(await status(other.body.orderId)).toEqual(['PENDING', ['PENDING']]);
      expect(await status(theirs.body.orderId)).toEqual(['PENDING', ['PENDING']]);
      expect(await ctx.prisma.auditLog.findMany({ where: { action: 'order.replaced' } })).toMatchObject([
        { targetId: first.body.orderId, metadata: { replacedBy: second.body.orderId } },
      ]);
    });

    it('checkout is refused while a transfer receipt for the course awaits approval', async () => {
      const { course, learner } = await setup();
      const co = await ctx.http().post('/v1/checkout').set(learner.auth).send({ currency: 'MMK', provider: 'BANK_TRANSFER', courseIds: [course.id] });
      await ctx.http().post(`/v1/payments/${co.body.paymentId}/proof`).set(learner.auth)
        .field('transferRef', 'KBZ-123456').attach('file', PNG, { filename: 'receipt.png', contentType: 'image/png' });

      const again = await ctx.http().post('/v1/checkout').set(learner.auth).send({ currency: 'MMK', provider: 'KBZPAY', courseIds: [course.id] });
      expect(again.status).toBe(409);
      expect(again.body.error.code).toBe('ORDER_AWAITING_APPROVAL');
      expect(await ctx.prisma.order.count()).toBe(1);
      expect((await ctx.prisma.order.findUniqueOrThrow({ where: { id: co.body.orderId } })).status).toBe('AWAITING_APPROVAL');
    });

    it('a cart with a course awaiting receipt approval still buys the other courses', async () => {
      const { instructor, course, learner } = await setup();
      const otherCourse = await seedCourse(ctx, instructor.id);
      const co = await ctx.http().post('/v1/checkout').set(learner.auth).send({ currency: 'MMK', provider: 'BANK_TRANSFER', courseIds: [course.id] });
      await ctx.http().post(`/v1/payments/${co.body.paymentId}/proof`).set(learner.auth)
        .field('transferRef', 'KBZ-123456').attach('file', PNG, { filename: 'receipt.png', contentType: 'image/png' });

      const mixed = await ctx.http().post('/v1/checkout').set(learner.auth).send({ currency: 'MMK', provider: 'KBZPAY', courseIds: [course.id, otherCourse.id] });
      expect(mixed.status).toBe(201);
      const items = await ctx.prisma.orderItem.findMany({ where: { orderId: mixed.body.orderId } });
      expect(items.map((i) => i.courseId)).toEqual([otherCourse.id]);
      expect((await ctx.prisma.order.findUniqueOrThrow({ where: { id: co.body.orderId } })).status).toBe('AWAITING_APPROVAL');
    });

    it('checkouts at the same moment (double click, repeated taps) leave one live order', async () => {
      const { instructor, learner } = await setup();
      // 5 at once, 5 rounds: without the buyer lock this leaves several PENDING orders (seen 3 of 5).
      // (At 10 at once some requests time out waiting, with or without the lock: the bug-9 class, FIX-10.)
      for (let round = 0; round < 5; round++) {
        const c = await seedCourse(ctx, instructor.id);
        const send = () => ctx.http().post('/v1/checkout').set(learner.auth).send({ currency: 'MMK', provider: 'KBZPAY', courseIds: [c.id] });
        const results = await Promise.all(Array.from({ length: 5 }, send));
        expect(results.map((r) => r.status)).toEqual(Array(5).fill(201));
        expect(await ctx.prisma.order.count({ where: { status: 'PENDING', items: { some: { courseId: c.id } } } })).toBe(1);
        expect(await ctx.prisma.order.count({ where: { status: 'CANCELLED', items: { some: { courseId: c.id } } } })).toBe(4);
      }
    });

    it('an open bank-transfer order is not replaced; its receipt still counts', async () => {
      const { course, learner } = await setup();
      // the buyer may already have sent the money for this one
      const transfer = await ctx.http().post('/v1/checkout').set(learner.auth).send({ currency: 'MMK', provider: 'BANK_TRANSFER', courseIds: [course.id] });
      const card = await ctx.http().post('/v1/checkout').set(learner.auth).send({ currency: 'MMK', provider: 'KBZPAY', courseIds: [course.id] });
      expect((await ctx.prisma.order.findUniqueOrThrow({ where: { id: transfer.body.orderId } })).status).toBe('PENDING');

      const receipt = await ctx.http().post(`/v1/payments/${transfer.body.paymentId}/proof`).set(learner.auth)
        .field('transferRef', 'KBZ-123456').attach('file', PNG, { filename: 'receipt.png', contentType: 'image/png' });
      expect(receipt.body.status).toBe('AWAITING_APPROVAL');

      // both paid: one enrollment, one earning, the second payment becomes a refund request
      await ctx.http().post(`/v1/payments/${card.body.paymentId}/simulate`).set(learner.auth).send({ outcome: 'success' });
      const admin = await login(ctx, 'boss@test.local');
      const pending = await ctx.http().get('/v1/admin/payments/pending').set(admin.auth);
      await ctx.http().post(`/v1/admin/payment-proofs/${pending.body[0].id}/approve`).set(admin.auth).send({});
      expect(await ctx.prisma.enrollment.count()).toBe(1);
      expect(await ctx.prisma.instructorEarning.count()).toBe(1);
      expect(await ctx.prisma.refund.findMany()).toMatchObject([{ orderId: transfer.body.orderId, status: 'REQUESTED' }]);
    });

    it('a declined payment for a replaced order leaves it "replaced"', async () => {
      const { course, learner } = await setup();
      const first = await ctx.http().post('/v1/checkout').set(learner.auth).send({ currency: 'MMK', provider: 'KBZPAY', courseIds: [course.id] });
      await ctx.http().post('/v1/checkout').set(learner.auth).send({ currency: 'USD', provider: 'STRIPE', courseIds: [course.id] });
      const declined = await ctx.http().post(`/v1/payments/${first.body.paymentId}/simulate`).set(learner.auth).send({ outcome: 'fail' });
      expect(declined.status).toBe(200);
      const o = await ctx.prisma.order.findUniqueOrThrow({ where: { id: first.body.orderId }, include: { payments: true } });
      expect([o.status, o.payments.map((p) => p.status)]).toEqual(['CANCELLED', ['CANCELLED']]);
    });

    it('a reorder at the same moment as a payment confirmation: no error, one enrollment, one earning', async () => {
      const { instructor, learner } = await setup();
      for (let round = 0; round < 5; round++) {
        const c = await seedCourse(ctx, instructor.id);
        const first = await ctx.http().post('/v1/checkout').set(learner.auth).send({ currency: 'MMK', provider: 'KBZPAY', courseIds: [c.id] });
        const [reorder, paid] = await Promise.all([
          ctx.http().post('/v1/checkout').set(learner.auth).send({ currency: 'MMK', provider: 'STRIPE', courseIds: [c.id] }),
          ctx.http().post(`/v1/payments/${first.body.paymentId}/simulate`).set(learner.auth).send({ outcome: 'success' }),
        ]);
        // Either the reorder ran first and replaced the first order (201), or the payment ran first and the
        // reorder found the course already bought (400). Never a 201 that replaced nothing: that would be a
        // new payable order next to a paid one.
        const replaced = await ctx.prisma.auditLog.count({ where: { action: 'order.replaced', targetId: first.body.orderId } });
        expect(reorder.status === 201 ? replaced : reorder.status).toBe(reorder.status === 201 ? 1 : 400);
        expect(paid.status).toBe(200);
        expect(await ctx.prisma.enrollment.count({ where: { courseId: c.id } })).toBe(1);
        expect(await ctx.prisma.instructorEarning.count({ where: { orderItem: { courseId: c.id } } })).toBe(1);
      }
    });
  });

  describe('learning → certificate', () => {
    it('progress, quiz grading and certificate issue + public verification', async () => {
      const { instructor, learner } = await setup();
      const course = await seedCourse(ctx, instructor.id, { free: true });
      await ctx.http().post(`/v1/courses/${course.id}/enroll`).set(learner.auth);
      const [videoLesson, quizLesson] = course.sections[0]!.lessons;
      const question = quizLesson!.quiz!.questions[0]!;
      const right = question.options.find((o) => o.isCorrect)!.id;
      const wrong = question.options.find((o) => !o.isCorrect)!.id;

      // answers are never sent to the learner
      const quizView = await ctx.http().get(`/v1/lessons/${quizLesson!.id}`).set(learner.auth);
      expect(JSON.stringify(quizView.body)).not.toContain('isCorrect');

      // watching 90% completes the video lesson
      const watched = await watch(learner.auth, videoLesson!.id, 0, 95);
      expect(watched.body).toMatchObject({ progressPercent: 50, courseCompleted: false });

      const fail = await ctx.http().post(`/v1/quizzes/${quizLesson!.quiz!.id}/attempts`).set(learner.auth).send({ answers: { [question.id]: [wrong] } });
      expect(fail.body).toMatchObject({ score: 0, passed: false, certificateSerial: null });
      expect(fail.body.questions[0].correctOptionIds).toEqual([right]);

      const pass = await ctx.http().post(`/v1/quizzes/${quizLesson!.quiz!.id}/attempts`).set(learner.auth).send({ answers: { [question.id]: [right] } });
      expect(pass.body).toMatchObject({ score: 100, passed: true, progressPercent: 100, courseCompleted: true });
      expect(pass.body.certificateSerial).toMatch(/^EDU-[A-F0-9]{5}-[A-F0-9]{5}$/);

      const cert = await ctx.http().get(`/v1/certificates/${pass.body.certificateSerial}`);
      expect(cert.body).toMatchObject({ learnerName: 'Learner', courseTitle: 'TypeScript in Practice', instructorName: 'Teacher', valid: true });
      expect(cert.body.qrSvg).toContain('<svg');
      expect((await ctx.http().get('/v1/certificates/EDU-00000-00000')).status).toBe(404);

      const curriculum = await ctx.http().get(`/v1/learn/${course.slug}`).set(learner.auth);
      expect(curriculum.body).toMatchObject({ access: 'enrolled', progressPercent: 100, certificateSerial: pass.body.certificateSerial });
    });

    it('progress on a quiz lesson never completes it; only a passed attempt does', async () => {
      const { instructor, learner } = await setup();
      const course = await seedCourse(ctx, instructor.id, { free: true });
      await ctx.http().post(`/v1/courses/${course.id}/enroll`).set(learner.auth);
      const [videoLesson, quizLesson] = course.sections[0]!.lessons;
      const question = quizLesson!.quiz!.questions[0]!;
      const right = question.options.find((o) => o.isCorrect)!.id;
      const learnerRow = await ctx.prisma.user.findUniqueOrThrow({ where: { email: 'learn@test.local' } });

      expect(await watch(learner.auth, videoLesson!.id, 0, 95)).toMatchObject({ body: { progressPercent: 50 } });

      // a "watched to the end" report on the quiz lesson must not count as passing it
      const skipped = await ctx.http().post(`/v1/lessons/${quizLesson!.id}/progress`).set(learner.auth).send({ positionSec: 100, durationSec: 100 });
      expect(skipped.status).toBe(200);
      expect(skipped.body?.courseCompleted ?? false).toBe(false);
      const quizProgress = await ctx.prisma.lessonProgress.findUnique({ where: { userId_lessonId: { userId: learnerRow.id, lessonId: quizLesson!.id } } });
      expect(quizProgress?.completedAt ?? null).toBeNull();
      expect(await ctx.prisma.certificate.count({ where: { userId: learnerRow.id } })).toBe(0);
      const enrollment = await ctx.prisma.enrollment.findUniqueOrThrow({ where: { userId_courseId: { userId: learnerRow.id, courseId: course.id } } });
      expect(enrollment.completedAt).toBeNull();

      // marking it complete directly is refused too
      expect((await ctx.http().post(`/v1/lessons/${quizLesson!.id}/complete`).set(learner.auth)).status).toBe(400);

      // passing the quiz still completes the course and issues the certificate
      const pass = await ctx.http().post(`/v1/quizzes/${quizLesson!.quiz!.id}/attempts`).set(learner.auth).send({ answers: { [question.id]: [right] } });
      expect(pass.body).toMatchObject({ passed: true, progressPercent: 100, courseCompleted: true });
      expect(await ctx.prisma.certificate.count({ where: { userId: learnerRow.id } })).toBe(1);
    });

    it('skipping ahead in a video never completes it; only time actually watched counts', async () => {
      const { instructor, learner } = await setup();
      const course = await seedCourse(ctx, instructor.id, { free: true });
      await ctx.http().post(`/v1/courses/${course.id}/enroll`).set(learner.auth);
      const videoId = course.sections[0]!.lessons[0]!.id;
      const learnerRow = await ctx.prisma.user.findUniqueOrThrow({ where: { email: 'learn@test.local' } });
      const progress = () => ctx.prisma.lessonProgress.findUniqueOrThrow({ where: { userId_lessonId: { userId: learnerRow.id, lessonId: videoId } } });

      // watch 15 s, then jump to 95 % (the next report 15 s later)
      await watch(learner.auth, videoId, 0, 15);
      const jumped = await watch(learner.auth, videoId, 95, 95);
      expect(jumped.status).toBe(200);
      expect((jumped.body as { progressPercent?: number } | null)?.progressPercent).toBeUndefined();
      expect(await progress()).toMatchObject({ positionSec: 95, watchedSec: 15, completedAt: null });

      // a single report at the very end, or a client claiming a shorter video, doesn't complete it either
      await watch(learner.auth, videoId, 100, 100);
      await watch(learner.auth, videoId, 9, 9, 10);
      expect((await progress()).completedAt).toBeNull();

      // the same report fired many times at once is credited once at most
      await ctx.prisma.lessonProgress.updateMany({ where: { lessonId: videoId }, data: { updatedAt: new Date(Date.now() - 15_000) } });
      const before = (await progress()).watchedSec;
      await Promise.all(Array.from({ length: 5 }, () => ctx.http().post(`/v1/lessons/${videoId}/progress`).set(learner.auth).send({ positionSec: 24, durationSec: 100 })));
      expect((await progress()).watchedSec - before).toBe(15);

      // watching from the start does complete it
      await watch(learner.auth, videoId, 0, 95);
      expect((await progress()).completedAt).not.toBeNull();
      expect(await ctx.prisma.enrollment.findUniqueOrThrow({ where: { userId_courseId: { userId: learnerRow.id, courseId: course.id } } })).toMatchObject({ progressPercent: 50 });
    });

    it('a learner can unmark a lesson; quizzes stay complete; an issued certificate stays valid', async () => {
      const { instructor, learner } = await setup();
      const course = await seedCourse(ctx, instructor.id, { free: true });
      await ctx.http().post(`/v1/courses/${course.id}/enroll`).set(learner.auth);
      const [videoLesson, quizLesson] = course.sections[0]!.lessons;
      const question = quizLesson!.quiz!.questions[0]!;
      const right = question.options.find((o) => o.isCorrect)!.id;
      const learnerRow = await ctx.prisma.user.findUniqueOrThrow({ where: { email: 'learn@test.local' } });
      const videoProgress = () => ctx.prisma.lessonProgress.findUniqueOrThrow({ where: { userId_lessonId: { userId: learnerRow.id, lessonId: videoLesson!.id } } });

      // watched to completion, then unmarked: progress drops and watched time starts over
      await watch(learner.auth, videoLesson!.id, 0, 95);
      const unmarked = await ctx.http().delete(`/v1/lessons/${videoLesson!.id}/complete`).set(learner.auth);
      expect(unmarked.status).toBe(200);
      expect(unmarked.body).toMatchObject({ progressPercent: 0, courseCompleted: false });
      expect(await videoProgress()).toMatchObject({ completedAt: null, watchedSec: 0 });
      // the next progress report doesn't tick it again by itself
      await watch(learner.auth, videoLesson!.id, 15, 15);
      expect((await videoProgress()).completedAt).toBeNull();

      // complete the course, then unmark: the quiz can't be unmarked, the certificate stays valid
      await ctx.http().post(`/v1/lessons/${videoLesson!.id}/complete`).set(learner.auth);
      const pass = await ctx.http().post(`/v1/quizzes/${quizLesson!.quiz!.id}/attempts`).set(learner.auth).send({ answers: { [question.id]: [right] } });
      expect(pass.body).toMatchObject({ courseCompleted: true });
      expect((await ctx.http().delete(`/v1/lessons/${quizLesson!.id}/complete`).set(learner.auth)).status).toBe(400);
      const again = await ctx.http().delete(`/v1/lessons/${videoLesson!.id}/complete`).set(learner.auth);
      expect(again.body).toMatchObject({ progressPercent: 50, courseCompleted: false, certificateSerial: pass.body.certificateSerial });
      expect((await ctx.http().get(`/v1/certificates/${pass.body.certificateSerial}`)).body).toMatchObject({ valid: true });

      // only enrolled learners, and only when signed in
      await createUser(ctx, { email: 'other@test.local' });
      const other = await login(ctx, 'other@test.local');
      expect((await ctx.http().delete(`/v1/lessons/${videoLesson!.id}/complete`).set(other.auth)).body.error.code).toBe('NOT_ENROLLED');
      expect((await ctx.http().delete(`/v1/lessons/${videoLesson!.id}/complete`)).status).toBe(401);
    });

    it('reviews update the course rating; Q&A notifies and marks instructor answers', async () => {
      const { instructor, learner } = await setup();
      const course = await seedCourse(ctx, instructor.id, { free: true });
      const lessonId = course.sections[0]!.lessons[0]!.id;
      expect((await ctx.http().put(`/v1/courses/${course.id}/review`).set(learner.auth).send({ rating: 5 })).body.error.code).toBe('NOT_ENROLLED');
      await ctx.http().post(`/v1/courses/${course.id}/enroll`).set(learner.auth);
      await ctx.http().put(`/v1/courses/${course.id}/review`).set(learner.auth).send({ rating: 4, body: 'Great pace' });
      const c = await ctx.prisma.course.findUniqueOrThrow({ where: { id: course.id } });
      expect([Number(c.ratingAvg), c.ratingCount]).toEqual([4, 1]);

      await ctx.http().post(`/v1/lessons/${lessonId}/questions`).set(learner.auth).send({ title: 'Which editor?', body: 'Which editor do you use?' });
      const teacher = await login(ctx, 'teach@test.local');
      const qs = await ctx.http().get(`/v1/lessons/${lessonId}/questions`).set(teacher.auth);
      const thread = await ctx.http().post(`/v1/questions/${qs.body[0].id}/answers`).set(teacher.auth).send({ body: 'VS Code' });
      expect(thread.body[0]).toMatchObject({ isResolved: true, answers: [{ isInstructor: true, body: 'VS Code' }] });
      const notes = await ctx.http().get('/v1/me/notifications').set(learner.auth);
      expect(notes.body.items[0]).toMatchObject({ type: 'QA_REPLY', title: 'Your instructor replied' });
    });
  });

  describe('double clicks and parallel requests', () => {
    it('"Enroll for free" sent five times at once enrols once; requests that meet the first one succeed too', async () => {
      const { instructor, learner } = await setup();
      const learnerRow = await ctx.prisma.user.findUniqueOrThrow({ where: { email: 'learn@test.local' } });
      for (let round = 0; round < 3; round++) {
        const course = await seedCourse(ctx, instructor.id, { free: true });
        const results = await Promise.all(Array.from({ length: 5 }, () => ctx.http().post(`/v1/courses/${course.id}/enroll`).set(learner.auth)));
        // racing the first one: success; arriving after it finished: the existing "already enrolled" answer
        expect(results.every((r) => (r.status === 201 && r.body.enrolled === true) || (r.status === 409 && r.body.error.code === 'ALREADY_ENROLLED'))).toBe(true);
        expect(await ctx.prisma.enrollment.count({ where: { userId: learnerRow.id, courseId: course.id } })).toBe(1);
        expect((await ctx.prisma.course.findUniqueOrThrow({ where: { id: course.id } })).enrollmentCount).toBe(1);
      }
    });

    it('a learner whose earlier enrolment was revoked is not told "enrolled" by a free enrol', async () => {
      const { instructor, learner } = await setup();
      const learnerRow = await ctx.prisma.user.findUniqueOrThrow({ where: { email: 'learn@test.local' } });
      const course = await seedCourse(ctx, instructor.id, { free: true });
      await ctx.prisma.enrollment.create({ data: { userId: learnerRow.id, courseId: course.id, source: 'FREE', status: 'REVOKED' } });
      const res = await ctx.http().post(`/v1/courses/${course.id}/enroll`).set(learner.auth);
      expect(res.body.enrolled).toBeUndefined();
      expect(res.status).toBe(409);
      expect((await ctx.prisma.enrollment.findFirstOrThrow({ where: { userId: learnerRow.id, courseId: course.id } })).status).toBe('REVOKED');
    });

    it('a quiz submitted five times at once is answered cleanly and numbered without gaps', async () => {
      const { instructor, learner } = await setup();
      const learnerRow = await ctx.prisma.user.findUniqueOrThrow({ where: { email: 'learn@test.local' } });
      for (let round = 0; round < 3; round++) {
        const course = await seedCourse(ctx, instructor.id, { free: true });
        await ctx.http().post(`/v1/courses/${course.id}/enroll`).set(learner.auth);
        const quiz = course.sections[0]!.lessons[1]!.quiz!;
        const question = quiz.questions[0]!;
        const wrong = question.options.find((o) => !o.isCorrect)!.id;
        const results = await Promise.all(Array.from({ length: 5 }, () => ctx.http().post(`/v1/quizzes/${quiz.id}/attempts`).set(learner.auth).send({ answers: { [question.id]: [wrong] } })));
        const statuses = results.map((r) => r.status);
        expect(statuses.every((s) => s === 201 || s === 409)).toBe(true);
        expect(results.filter((r) => r.status === 409).every((r) => r.body.error.code === 'QUIZ_ATTEMPT_DUPLICATE')).toBe(true);
        const numbers = (await ctx.prisma.quizAttempt.findMany({ where: { quizId: quiz.id, userId: learnerRow.id }, orderBy: { attemptNo: 'asc' } })).map((a) => a.attemptNo);
        expect(numbers).toEqual(numbers.map((_, i) => i + 1));
        expect(numbers).toHaveLength(statuses.filter((s) => s === 201).length);
      }
    });

    it('the last lesson completed from two tabs at once gives both the same certificate', async () => {
      const { instructor, learner } = await setup();
      const learnerRow = await ctx.prisma.user.findUniqueOrThrow({ where: { email: 'learn@test.local' } });
      for (let round = 0; round < 3; round++) {
        const course = await seedCourse(ctx, instructor.id, { free: true });
        await ctx.http().post(`/v1/courses/${course.id}/enroll`).set(learner.auth);
        const [videoLesson, quizLesson] = course.sections[0]!.lessons;
        const question = quizLesson!.quiz!.questions[0]!;
        const right = question.options.find((o) => o.isCorrect)!.id;
        await ctx.http().post(`/v1/quizzes/${quizLesson!.quiz!.id}/attempts`).set(learner.auth).send({ answers: { [question.id]: [right] } });
        const [a, b] = await Promise.all([0, 1].map(() => ctx.http().post(`/v1/lessons/${videoLesson!.id}/complete`).set(learner.auth)));
        expect([a!.status, b!.status]).toEqual([200, 200]);
        expect(a!.body.certificateSerial).toBeTruthy();
        expect(b!.body.certificateSerial).toBe(a!.body.certificateSerial);
        expect(await ctx.prisma.certificate.count({ where: { userId: learnerRow.id, courseId: course.id } })).toBe(1);
      }
    });
  });

  describe('instructor builder → admin approval', () => {
    it('builds a course, is blocked until complete, then approved into the catalog', async () => {
      await setup();
      const teacher = await login(ctx, 'teach@test.local');
      const category = await ctx.prisma.category.findFirstOrThrow();

      let c = (await ctx.http().post('/v1/instructor/courses').set(teacher.auth).send({ title: 'Docker from Zero' })).body;
      const sectionId = c.sections[0].id;
      c = (await ctx.http().post('/v1/instructor/lessons').set(teacher.auth).send({ sectionId, title: 'What is a container', type: 'VIDEO' })).body;
      c = (await ctx.http().post('/v1/instructor/lessons').set(teacher.auth).send({ sectionId, title: 'Quiz', type: 'QUIZ' })).body;
      const [videoLesson, quizLesson] = c.sections[0].lessons;

      const early = await ctx.http().post(`/v1/instructor/courses/${c.id}/submit`).set(teacher.auth);
      expect(early.body.error.code).toBe('COURSE_NOT_READY');
      expect(early.body.error.details.problems).toEqual(expect.arrayContaining(['Choose a category', 'Add a video to “What is a container”']));

      await ctx.http().patch(`/v1/instructor/courses/${c.id}`).set(teacher.auth).send({
        description: 'Learn containers, images, volumes and compose from scratch with hands-on labs.',
        categoryId: category.id,
        priceUsd: 1500,
        priceMmk: 67500,
      });
      await ctx.http().patch(`/v1/instructor/lessons/${videoLesson.id}`).set(teacher.auth).send({ videoUrl: VIDEO, durationSec: 600 });
      const badQuiz = await ctx.http().put(`/v1/instructor/lessons/${quizLesson.id}/quiz`).set(teacher.auth).send({
        passingScore: 70,
        questions: [{ type: 'SINGLE_CHOICE', prompt: 'Pick', options: [{ text: 'a', isCorrect: false }, { text: 'b', isCorrect: false }] }],
      });
      expect(badQuiz.body.error.code).toBe('VALIDATION_FAILED');
      await ctx.http().put(`/v1/instructor/lessons/${quizLesson.id}/quiz`).set(teacher.auth).send({
        passingScore: 70,
        questions: [{ type: 'TRUE_FALSE', prompt: 'Containers share the host kernel', options: [{ text: 'True', isCorrect: true }, { text: 'False', isCorrect: false }] }],
      });

      // drag quiz above the video
      const reordered = await ctx.http().put(`/v1/instructor/courses/${c.id}/curriculum-order`).set(teacher.auth)
        .send({ sections: [{ id: sectionId, lessonIds: [quizLesson.id, videoLesson.id] }] });
      expect(reordered.body.sections[0].lessons.map((l: { id: string }) => l.id)).toEqual([quizLesson.id, videoLesson.id]);
      expect(reordered.body.totalDurationSec).toBe(600);

      const submitted = await ctx.http().post(`/v1/instructor/courses/${c.id}/submit`).set(teacher.auth);
      expect(submitted.body.status).toBe('PENDING_REVIEW');
      expect((await ctx.http().patch(`/v1/instructor/courses/${c.id}`).set(teacher.auth).send({ priceUsd: 1 })).body.error.code).toBe('COURSE_LOCKED');

      const admin = await login(ctx, 'boss@test.local');
      const queue = await ctx.http().get('/v1/admin/courses').set(admin.auth);
      expect(queue.body.map((x: { id: string }) => x.id)).toContain(c.id);
      expect((await ctx.http().post(`/v1/admin/courses/${c.id}/approve`).set(teacher.auth)).status).toBe(403);
      await ctx.http().post(`/v1/admin/courses/${c.id}/approve`).set(admin.auth);

      const catalog = await ctx.http().get('/v1/courses?q=docker');
      expect(catalog.body.items[0]).toMatchObject({ id: c.id, status: 'PUBLISHED', lessonCount: 2 });
      const notes = await ctx.http().get('/v1/me/notifications').set(teacher.auth);
      expect(notes.body.items[0].title).toBe('Course approved');
    });

    it('revenue dashboard aggregates paid orders across currencies', async () => {
      const { course, learner } = await setup();
      const co = await ctx.http().post('/v1/checkout').set(learner.auth).send({ currency: 'MMK', provider: 'KBZPAY', courseIds: [course.id] });
      await ctx.http().post(`/v1/payments/${co.body.paymentId}/simulate`).set(learner.auth).send({ outcome: 'success' });
      const admin = await login(ctx, 'boss@test.local');
      const rev = await ctx.http().get('/v1/admin/revenue?days=30').set(admin.auth);
      expect(rev.body.totals).toMatchObject({ grossUsd: 2000, platformUsd: 600, instructorUsd: 1400, orders: 1, sales: 1 });
      expect(rev.body.byCurrency).toEqual({ USD: 0, MMK: 90000 });
      expect(rev.body.series).toHaveLength(30);
      expect(rev.body.topCourses[0]).toMatchObject({ title: 'TypeScript in Practice', sales: 1 });

      const teacher = await login(ctx, 'teach@test.local');
      const stats = await ctx.http().get('/v1/instructor/stats').set(teacher.auth);
      expect(stats.body.totals).toMatchObject({ students: 1, lifetimeEarningsUsd: 1400, pendingUsd: 1400 });
    });
  });
});
