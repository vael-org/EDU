import { createTestApp, createUser, login, resetDb, TestContext } from './helpers';

describe('Lecturer support (e2e)', () => {
  let ctx: TestContext;
  beforeAll(async () => (ctx = await createTestApp()));
  afterAll(async () => ctx.close());
  beforeEach(async () => resetDb(ctx));

  const setup = async () => {
    const teacher = await createUser(ctx, { email: 't@test.local', role: 'INSTRUCTOR', name: 'Teacher Tim' });
    const rival = await createUser(ctx, { email: 'r@test.local', role: 'INSTRUCTOR', name: 'Rival' });
    await createUser(ctx, { email: 'l@test.local', name: 'Learner' });
    await createUser(ctx, { email: 'a@test.local', role: 'ADMIN', name: 'Admin Anna' });
    const mk = (instructorId: string, title: string) =>
      ctx.prisma.course.create({ data: { slug: `c-${Math.random().toString(36).slice(2, 8)}`, title, description: 'x', instructorId, status: 'PUBLISHED', publishedAt: new Date(), priceEur: 1000 } });
    return {
      teacher,
      own: await mk(teacher.id, 'Figma basics'),
      theirs: await mk(rival.id, 'Rival course'),
      t: await login(ctx, 't@test.local'),
      r: await login(ctx, 'r@test.local'),
      l: await login(ctx, 'l@test.local'),
      a: await login(ctx, 'a@test.local'),
    };
  };

  const complaint = (courseId?: string) => ({ category: 'COMPLAINT', subject: 'A learner keeps asking for refunds', body: 'Learner X asked four times in a week.', ...(courseId && { courseId }) });

  it('a lecturer opens a request about their own course; nobody else can read it', async () => {
    const s = await setup();
    const res = await ctx.http().post('/v1/support').set(s.t.auth).send(complaint(s.own.id));
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ category: 'COMPLAINT', status: 'OPEN', course: { id: s.own.id, title: 'Figma basics' } });

    expect((await ctx.http().post('/v1/support').set(s.t.auth).send(complaint(s.theirs.id))).status).toBe(400);
    expect((await ctx.http().post('/v1/support').set(s.l.auth).send(complaint())).status).toBe(403);
    expect((await ctx.http().post('/v1/support').send(complaint())).status).toBe(401);

    expect((await ctx.http().get(`/v1/support/${res.body.id}`).set(s.r.auth)).status).toBe(404);
    expect((await ctx.http().post(`/v1/support/${res.body.id}/messages`).set(s.r.auth).send({ body: 'hi' })).status).toBe(404);
    expect((await ctx.http().get('/v1/support').set(s.r.auth)).body).toEqual([]);
    const mine = await ctx.http().get('/v1/support').set(s.t.auth);
    expect(mine.body.map((x: { id: string }) => x.id)).toEqual([res.body.id]);
  });

  it('validates input', async () => {
    const s = await setup();
    const post = (body: object) => ctx.http().post('/v1/support').set(s.t.auth).send(body);
    expect((await post({ ...complaint(), body: 'x'.repeat(4001) })).status).toBe(400);
    expect((await post({ ...complaint(), subject: 'Hi' })).status).toBe(400);
    expect((await post({ ...complaint(), category: 'BILLING' })).status).toBe(400);
    expect((await post({ category: 'PORTFOLIO_CHANGE', subject: 'Change my headline', body: 'Please' })).status).toBe(400);
    expect((await post({ category: 'PORTFOLIO_CHANGE', subject: 'Change my headline', body: 'Please', field: 'headline' })).status).toBe(201);
  });

  it('the team answers as "EDU Support"; status follows who wrote last; the lecturer is notified', async () => {
    const s = await setup();
    const t = (await ctx.http().post('/v1/support').set(s.t.auth).send(complaint(s.own.id))).body;

    const queue = await ctx.http().get('/v1/admin/support').set(s.a.auth);
    expect(queue.body).toHaveLength(1);
    expect(queue.body[0]).toMatchObject({ id: t.id, status: 'OPEN', unread: 1, instructor: { name: 'Teacher Tim' } });
    expect((await ctx.http().get('/v1/admin/support?category=PAYOUT').set(s.a.auth)).body).toEqual([]);
    expect((await ctx.http().get('/v1/admin/overview/counts').set(s.a.auth)).body).toMatchObject({ openSupport: 1 });

    const reply = await ctx.http().post(`/v1/admin/support/${t.id}/messages`).set(s.a.auth).send({ body: 'Thanks, we are looking into it.' });
    expect(reply.status).toBe(201);
    // Shown as "EDU Support", but the log keeps which admin wrote it.
    expect(await ctx.prisma.auditLog.findFirst({ where: { action: 'support.reply', targetId: t.id }, select: { actor: { select: { name: true } } } })).toMatchObject({ actor: { name: 'Admin Anna' } });
    expect((await ctx.http().get('/v1/admin/support').set(s.a.auth)).body).toEqual([]);
    expect((await ctx.http().get('/v1/admin/support?status=ANSWERED').set(s.a.auth)).body[0].unread).toBe(0);

    const n = await ctx.prisma.notification.findFirstOrThrow({ where: { userId: s.teacher.id, type: 'SUPPORT' } });
    expect(n.data).toMatchObject({ ticketId: t.id });
    expect(ctx.otps.emails.find((m) => m.to === 't@test.local')).toMatchObject({ subject: `EDU Support replied: ${t.subject}` });

    expect((await ctx.http().get('/v1/support').set(s.t.auth)).body[0]).toMatchObject({ status: 'ANSWERED', unread: 1 });
    const thread = await ctx.http().get(`/v1/support/${t.id}`).set(s.t.auth);
    expect(thread.body.messages.map((m: { senderName: string; fromTeam: boolean }) => [m.senderName, m.fromTeam])).toEqual([
      ['Teacher Tim', false],
      ['EDU Support', true],
    ]);
    expect(JSON.stringify(thread.body)).not.toContain('Admin Anna');
    expect((await ctx.http().get('/v1/support').set(s.t.auth)).body[0].unread).toBe(0);

    await ctx.http().post(`/v1/support/${t.id}/messages`).set(s.t.auth).send({ body: 'Thank you' });
    expect((await ctx.http().get(`/v1/support/${t.id}`).set(s.t.auth)).body.ticket.status).toBe('OPEN');
  });

  it('only the team closes a request, with a note; writing again reopens it', async () => {
    const s = await setup();
    const t = (await ctx.http().post('/v1/support').set(s.t.auth).send(complaint())).body;
    expect((await ctx.http().post(`/v1/support/${t.id}/resolve`).set(s.t.auth).send({ note: 'done done' })).status).toBe(404);
    expect((await ctx.http().post(`/v1/admin/support/${t.id}/resolve`).set(s.a.auth).send({})).status).toBe(400);
    const done = await ctx.http().post(`/v1/admin/support/${t.id}/resolve`).set(s.a.auth).send({ note: 'Refund policy explained to the learner' });
    expect(done.status).toBe(200);
    expect(done.body).toMatchObject({ status: 'RESOLVED', resolutionNote: 'Refund policy explained to the learner' });
    expect(await ctx.prisma.auditLog.count({ where: { action: 'support.resolve', targetId: t.id } })).toBe(1);
    expect(await ctx.prisma.notification.count({ where: { userId: s.teacher.id, type: 'SUPPORT' } })).toBe(1);

    // An email with the note and a link to the conversation.
    const mail = ctx.otps.emails.find((m) => m.to === 't@test.local' && m.subject.startsWith('Resolved:'));
    expect(mail?.text).toContain('Refund policy explained to the learner');
    expect(mail?.text).toContain(`/studio/support/${t.id}`);

    await ctx.http().post(`/v1/support/${t.id}/messages`).set(s.t.auth).send({ body: 'It happened again' });
    const reopened = (await ctx.http().get(`/v1/support/${t.id}`).set(s.t.auth)).body.ticket;
    expect(reopened).toMatchObject({ status: 'OPEN', resolvedAt: null });
  });

  it('admin routes are admin-only', async () => {
    const s = await setup();
    const t = (await ctx.http().post('/v1/support').set(s.t.auth).send(complaint())).body;
    expect((await ctx.http().get('/v1/admin/support').set(s.t.auth)).status).toBe(403);
    expect((await ctx.http().get('/v1/admin/support').set(s.l.auth)).status).toBe(403);
    expect((await ctx.http().post(`/v1/admin/support/${t.id}/messages`).set(s.t.auth).send({ body: 'x' })).status).toBe(403);
    expect((await ctx.http().get('/v1/admin/support')).status).toBe(401);
  });
  // Rate limits can't be hit here (the e2e app skips throttling, app.module.ts); their values are pinned in
  // src/modules/rate-limits.spec.ts.
});
