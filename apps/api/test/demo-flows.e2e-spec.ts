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

    it('free courses enroll directly; instructors cannot buy their own course', async () => {
      const { instructor, learner } = await setup();
      const free = await seedCourse(ctx, instructor.id, { free: true });
      expect((await ctx.http().post(`/v1/courses/${free.id}/enroll`).set(learner.auth)).body.enrolled).toBe(true);
      expect((await ctx.http().post(`/v1/courses/${free.id}/enroll`).set(learner.auth)).body.error.code).toBe('ALREADY_ENROLLED');
      const teacher = await login(ctx, 'teach@test.local');
      const paid = await seedCourse(ctx, instructor.id);
      expect((await ctx.http().post('/v1/cart').set(teacher.auth).send({ courseId: paid.id })).status).toBe(400);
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
      const watched = await ctx.http().post(`/v1/lessons/${videoLesson!.id}/progress`).set(learner.auth).send({ positionSec: 95, durationSec: 100 });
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
