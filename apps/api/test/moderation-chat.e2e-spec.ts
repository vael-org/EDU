import { createTestApp, createUser, login, resetDb, TestContext } from './helpers';

async function course(ctx: TestContext, instructorId: string, free = false) {
  return ctx.prisma.course.create({
    data: {
      slug: `c-${Math.random().toString(36).slice(2, 8)}`, title: free ? 'Free course' : 'Paid course', description: 'x', instructorId,
      status: 'PUBLISHED', publishedAt: new Date(), isFree: free, priceUsd: free ? 0 : 1000, priceMmk: free ? 0 : 45000,
      sections: { create: { title: 'S', position: 0, lessons: { create: { title: 'Bad video', type: 'VIDEO', position: 0, durationSec: 60 } } } },
    },
    include: { sections: { include: { lessons: true } } },
  });
}

async function buy(ctx: TestContext, auth: Record<string, string>, courseId: string) {
  const co = await ctx.http().post('/v1/checkout').set(auth).send({ currency: 'MMK', provider: 'KBZPAY', courseIds: [courseId] });
  await ctx.http().post(`/v1/payments/${co.body.paymentId}/simulate`).set(auth).send({ outcome: 'success' });
}

describe('Reports and chat (e2e)', () => {
  let ctx: TestContext;
  beforeAll(async () => (ctx = await createTestApp()));
  afterAll(async () => ctx.close());
  beforeEach(async () => resetDb(ctx));

  const setup = async () => {
    const teacher = await createUser(ctx, { email: 't@test.local', role: 'INSTRUCTOR', name: 'Teacher' });
    await createUser(ctx, { email: 'l@test.local', name: 'Learner' });
    await createUser(ctx, { email: 'a@test.local', role: 'ADMIN' });
    return { teacher, learner: await login(ctx, 'l@test.local'), admin: await login(ctx, 'a@test.local') };
  };

  describe('reports', () => {
    it('learner reports a lesson video; admin bans the instructor and unpublishes their courses', async () => {
      const { teacher, learner, admin } = await setup();
      const c = await course(ctx, teacher.id);
      const lessonId = c.sections[0]!.lessons[0]!.id;

      // cannot report a lesson they cannot see
      expect((await ctx.http().post('/v1/reports').set(learner.auth).send({ targetType: 'LESSON', targetId: lessonId, reason: 'INAPPROPRIATE' })).status).toBe(404);

      await buy(ctx, learner.auth, c.id);
      const r = await ctx.http().post('/v1/reports').set(learner.auth).send({ targetType: 'LESSON', targetId: lessonId, reason: 'COPYRIGHT', details: 'Copied from a paid course on another site' });
      expect(r.status).toBe(201);
      const dup = await ctx.http().post('/v1/reports').set(learner.auth).send({ targetType: 'LESSON', targetId: lessonId, reason: 'COPYRIGHT' });
      expect(dup.body.error.code).toBe('ALREADY_REPORTED');

      const teacherSession = await login(ctx, 't@test.local');
      const queue = await ctx.http().get('/v1/admin/reports').set(admin.auth);
      expect(queue.body).toHaveLength(1);
      expect(queue.body[0]).toMatchObject({ targetType: 'LESSON', reason: 'COPYRIGHT', reportedUser: { name: 'Teacher', reportsOpen: 1 }, context: { title: expect.stringContaining('Bad video') } });
      expect((await ctx.http().get('/v1/admin/overview/counts').set(admin.auth)).body.openReports).toBe(1);

      const res = await ctx.http().post(`/v1/admin/reports/${r.body.id}/resolve`).set(admin.auth).send({ action: 'BAN_USER', note: 'Repeated copyright violations' });
      expect(res.status).toBe(200);
      expect((await ctx.http().get('/v1/me').set(teacherSession.auth)).status).toBe(401);
      expect((await ctx.prisma.course.findUniqueOrThrow({ where: { id: c.id } })).status).toBe('UNPUBLISHED');
      // the learner who paid keeps access, and is told the outcome
      expect((await ctx.http().get(`/v1/lessons/${lessonId}`).set(learner.auth)).status).toBe(200);
      const mine = await ctx.http().get('/v1/me/reports').set(learner.auth);
      expect(mine.body[0]).toMatchObject({ status: 'RESOLVED', summary: 'Bad video' });
      const notes = await ctx.http().get('/v1/me/notifications').set(learner.auth);
      expect(notes.body.items.some((n: { type: string }) => n.type === 'REPORT_UPDATE')).toBe(true);
      expect(await ctx.prisma.auditLog.count({ where: { action: 'report.ban_user' } })).toBe(1);
    });

    it('instructor reports a learner; admin suspends; hiding a review recomputes the rating; dismiss leaves content', async () => {
      const { teacher, learner, admin } = await setup();
      const c = await course(ctx, teacher.id);
      await buy(ctx, learner.auth, c.id);
      const teacherAuth = (await login(ctx, 't@test.local')).auth;
      const learnerId = learner.user.id;

      await ctx.http().put(`/v1/courses/${c.id}/review`).set(learner.auth).send({ rating: 1, body: 'spam spam spam' });
      const review = await ctx.prisma.review.findFirstOrThrow();
      const rr = await ctx.http().post('/v1/reports').set(teacherAuth).send({ targetType: 'REVIEW', targetId: review.id, reason: 'SPAM' });
      await ctx.http().post(`/v1/admin/reports/${rr.body.id}/resolve`).set(admin.auth).send({ action: 'HIDE_CONTENT', note: 'Spam review' });
      expect((await ctx.prisma.review.findUniqueOrThrow({ where: { id: review.id } })).status).toBe('HIDDEN');
      expect((await ctx.prisma.course.findUniqueOrThrow({ where: { id: c.id } })).ratingCount).toBe(0);

      const ur = await ctx.http().post('/v1/reports').set(teacherAuth).send({ targetType: 'USER', targetId: learnerId, reason: 'HARASSMENT', details: 'Abusive messages to me' });
      expect((await ctx.http().post(`/v1/admin/reports/${ur.body.id}/resolve`).set(admin.auth).send({ action: 'HIDE_CONTENT', note: 'x' })).status).toBe(400);
      await ctx.http().post(`/v1/admin/reports/${ur.body.id}/resolve`).set(admin.auth).send({ action: 'SUSPEND_USER', note: 'Harassment', suspendDays: 3 });
      expect((await ctx.prisma.user.findUniqueOrThrow({ where: { id: learnerId } })).status).toBe('SUSPENDED');
      expect((await ctx.http().post(`/v1/admin/reports/${ur.body.id}/resolve`).set(admin.auth).send({ action: 'DISMISS', note: 'again' })).status).toBe(409);
    });

    it('rejects reporting yourself, "other" without details, and non-admin moderation', async () => {
      const { teacher, learner } = await setup();
      expect((await ctx.http().post('/v1/reports').set(learner.auth).send({ targetType: 'USER', targetId: learner.user.id, reason: 'SPAM' })).status).toBe(400);
      expect((await ctx.http().post('/v1/reports').set(learner.auth).send({ targetType: 'USER', targetId: teacher.id, reason: 'OTHER' })).body.error.code).toBe('VALIDATION_FAILED');
      expect((await ctx.http().get('/v1/admin/reports').set(learner.auth)).status).toBe(403);
    });
  });

  describe('chat', () => {
    it('opens only after buying a course from the instructor (free enrollment is not enough)', async () => {
      const { teacher, learner } = await setup();
      const free = await course(ctx, teacher.id, true);
      await ctx.http().post(`/v1/courses/${free.id}/enroll`).set(learner.auth);
      const denied = await ctx.http().post('/v1/chats').set(learner.auth).send({ instructorId: teacher.id });
      expect(denied.status).toBe(403);
      expect(denied.body.error.code).toBe('CHAT_NOT_ALLOWED');

      const paid = await course(ctx, teacher.id);
      await buy(ctx, learner.auth, paid.id);
      const chat = await ctx.http().post('/v1/chats').set(learner.auth).send({ instructorId: teacher.id });
      expect(chat.status).toBe(201);
      expect(chat.body).toMatchObject({ myRole: 'learner', with: { name: 'Teacher' }, canSend: true, courses: [{ title: 'Paid course' }] });
      // the same pair always gets the same thread
      expect((await ctx.http().post('/v1/chats').set(learner.auth).send({ instructorId: teacher.id })).body.id).toBe(chat.body.id);
    });

    it('messages flow both ways with unread counts, notifications and read receipts; strangers are kept out', async () => {
      const { teacher, learner } = await setup();
      const c = await course(ctx, teacher.id);
      await buy(ctx, learner.auth, c.id);
      const teacherAuth = (await login(ctx, 't@test.local')).auth;

      // instructor can start the chat with a paying student
      const fromTeacher = await ctx.http().post('/v1/chats').set(teacherAuth).send({ learnerId: learner.user.id });
      const id = fromTeacher.body.id;
      await ctx.http().post(`/v1/chats/${id}/messages`).set(learner.auth).send({ body: 'Hello teacher, a question on lesson 1' });
      await ctx.http().post(`/v1/chats/${id}/messages`).set(learner.auth).send({ body: 'Is the quiz required?' });

      expect((await ctx.http().get('/v1/chats/unread').set(teacherAuth)).body.unread).toBe(2);
      const notes = await ctx.http().get('/v1/me/notifications').set(teacherAuth);
      expect(notes.body.items.filter((n: { type: string }) => n.type === 'CHAT_MESSAGE')).toHaveLength(1); // one per burst

      const msgs = await ctx.http().get(`/v1/chats/${id}/messages`).set(teacherAuth);
      expect(msgs.body.map((m: { body: string }) => m.body)).toEqual(['Hello teacher, a question on lesson 1', 'Is the quiz required?']);
      expect((await ctx.http().get('/v1/chats/unread').set(teacherAuth)).body.unread).toBe(0);

      const reply = await ctx.http().post(`/v1/chats/${id}/messages`).set(teacherAuth).send({ body: 'Yes, pass it for the certificate.' });
      const after = await ctx.http().get(`/v1/chats/${id}/messages?after=${encodeURIComponent(msgs.body[1].createdAt)}`).set(learner.auth);
      expect(after.body).toEqual([expect.objectContaining({ id: reply.body.id, fromMe: false })]);

      await createUser(ctx, { email: 'x@test.local' });
      const stranger = await login(ctx, 'x@test.local');
      expect((await ctx.http().get(`/v1/chats/${id}/messages`).set(stranger.auth)).status).toBe(404);
      expect((await ctx.http().post(`/v1/chats/${id}/messages`).set(stranger.auth).send({ body: 'hi' })).status).toBe(404);
    });

    it('a reported message can be hidden; a banned person cannot be messaged', async () => {
      const { teacher, learner, admin } = await setup();
      const c = await course(ctx, teacher.id);
      await buy(ctx, learner.auth, c.id);
      const teacherAuth = (await login(ctx, 't@test.local')).auth;
      const id = (await ctx.http().post('/v1/chats').set(learner.auth).send({ instructorId: teacher.id })).body.id;
      const bad = await ctx.http().post(`/v1/chats/${id}/messages`).set(learner.auth).send({ body: 'rude words here' });

      const rep = await ctx.http().post('/v1/reports').set(teacherAuth).send({ targetType: 'MESSAGE', targetId: bad.body.id, reason: 'HARASSMENT' });
      const queue = await ctx.http().get('/v1/admin/reports').set(admin.auth);
      expect(queue.body[0].context.thread).toEqual([{ from: 'Learner', body: 'rude words here', reported: true }]);
      await ctx.http().post(`/v1/admin/reports/${rep.body.id}/resolve`).set(admin.auth).send({ action: 'HIDE_CONTENT', note: 'Abusive' });
      const seen = await ctx.http().get(`/v1/chats/${id}/messages`).set(teacherAuth);
      expect(seen.body[0]).toMatchObject({ hidden: true, body: 'This message was removed by EDU moderators.' });

      const rep2 = await ctx.http().post('/v1/reports').set(teacherAuth).send({ targetType: 'USER', targetId: learner.user.id, reason: 'HARASSMENT', details: 'Keeps sending abuse' });
      await ctx.http().post(`/v1/admin/reports/${rep2.body.id}/resolve`).set(admin.auth).send({ action: 'BAN_USER', note: 'Abuse' });
      const blocked = await ctx.http().post(`/v1/chats/${id}/messages`).set(teacherAuth).send({ body: 'hello?' });
      expect(blocked.body.error.code).toBe('CHAT_NOT_ALLOWED');
      const list = await ctx.http().get('/v1/chats').set(teacherAuth);
      expect(list.body[0].canSend).toBe(false);
    });
  });
});
