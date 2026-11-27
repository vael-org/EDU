import { createTestApp, createUser, device, login, PASSWORD, resetDb, TestContext } from './helpers';

describe('RBAC and admin user management (e2e)', () => {
  let ctx: TestContext;
  beforeAll(async () => (ctx = await createTestApp()));
  afterAll(async () => ctx.close());
  beforeEach(async () => resetDb(ctx));

  const setup = async () => {
    await createUser(ctx, { email: 'admin@test.local', role: 'ADMIN' });
    const learner = await createUser(ctx, { email: 'learner@test.local', name: 'Learner Lin' });
    await createUser(ctx, { email: 'teacher@test.local', role: 'INSTRUCTOR' });
    return { admin: await login(ctx, 'admin@test.local'), learner, learnerSession: await login(ctx, 'learner@test.local') };
  };

  it('only admins can reach admin endpoints', async () => {
    const { admin, learnerSession } = await setup();
    const teacher = await login(ctx, 'teacher@test.local');
    expect((await ctx.http().get('/v1/admin/users')).status).toBe(401);
    expect((await ctx.http().get('/v1/admin/users').set(learnerSession.auth)).status).toBe(403);
    expect((await ctx.http().get('/v1/admin/users').set(teacher.auth)).status).toBe(403);
    expect((await ctx.http().get('/v1/admin/users').set(admin.auth)).status).toBe(200);
  });

  it('lists users with search, filters and pagination', async () => {
    const { admin } = await setup();
    const all = await ctx.http().get('/v1/admin/users?pageSize=2').set(admin.auth);
    expect(all.body).toMatchObject({ total: 3, page: 1, pageSize: 2 });
    expect(all.body.items).toHaveLength(2);
    const search = await ctx.http().get('/v1/admin/users?q=lin').set(admin.auth);
    expect(search.body.items.map((u: { email: string }) => u.email)).toEqual(['learner@test.local']);
    const role = await ctx.http().get('/v1/admin/users?role=INSTRUCTOR').set(admin.auth);
    expect(role.body.total).toBe(1);
    const bad = await ctx.http().get('/v1/admin/users?role=GOD').set(admin.auth);
    expect(bad.status).toBe(400);
  });

  it('a ban takes effect immediately and is audited', async () => {
    const { admin, learner, learnerSession } = await setup();
    const res = await ctx.http().post(`/v1/admin/users/${learner.id}/ban`).set(admin.auth).send({ reason: 'Sharing paid content' });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('BANNED');

    expect((await ctx.http().get('/v1/me').set(learnerSession.auth)).status).toBe(401);
    const relogin = await ctx.http().post('/v1/auth/login').send({ identifier: 'learner@test.local', password: PASSWORD, device: device() });
    expect(relogin.status).toBe(403);
    expect(relogin.body.error.code).toBe('ACCOUNT_BANNED');

    const log = await ctx.prisma.auditLog.findFirstOrThrow({ where: { action: 'user.ban' } });
    expect(log).toMatchObject({ targetId: learner.id, metadata: { reason: 'Sharing paid content' } });

    await ctx.http().post(`/v1/admin/users/${learner.id}/restore`).set(admin.auth);
    expect((await ctx.http().post('/v1/auth/login').send({ identifier: 'learner@test.local', password: PASSWORD, device: device() })).status).toBe(200);
  });

  it('suspension reports the end date', async () => {
    const { admin, learner } = await setup();
    const until = new Date(Date.now() + 86_400_000).toISOString();
    await ctx.http().post(`/v1/admin/users/${learner.id}/suspend`).set(admin.auth).send({ reason: 'Spam in Q&A', until });
    const res = await ctx.http().post('/v1/auth/login').send({ identifier: 'learner@test.local', password: PASSWORD, device: device() });
    expect(res.body.error).toMatchObject({ code: 'ACCOUNT_SUSPENDED', details: { until } });
  });

  it('role changes apply to existing sessions immediately', async () => {
    const { admin, learner, learnerSession } = await setup();
    expect((await ctx.http().get('/v1/admin/users').set(learnerSession.auth)).status).toBe(403);
    await ctx.http().post(`/v1/admin/users/${learner.id}/role`).set(admin.auth).send({ role: 'ADMIN' });
    expect((await ctx.http().get('/v1/admin/users').set(learnerSession.auth)).status).toBe(200);
  });

  it('admins cannot ban or demote themselves', async () => {
    const { admin } = await setup();
    const res = await ctx.http().post(`/v1/admin/users/${admin.user.id}/role`).set(admin.auth).send({ role: 'LEARNER' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('CANNOT_MODIFY_SELF');
  });

  it('instructor application → admin approval → INSTRUCTOR role', async () => {
    const { admin, learner, learnerSession } = await setup();
    // The old 3-field route is gone: it skipped the required parts, the agreements and the daily limit.
    const old = await ctx.http().post('/v1/me/instructor-application').set(learnerSession.auth).send({ headline: 'Python teacher', bio: 'I have taught Python in Utrecht for eight years.' });
    expect(old.status).toBe(404);
    // A submitted application (the full flow is in instructor-applications.e2e-spec.ts); approve through the users route.
    await ctx.prisma.instructorProfile.create({
      data: { userId: learner.id, status: 'PENDING', application: { displayName: 'Learner Lin', headline: 'Python teacher', acceptTerms: true, acceptPrivacy: true, confirmTrue: true } },
    });
    expect((await ctx.http().get('/v1/me').set(learnerSession.auth)).body.instructorStatus).toBe('PENDING');

    const approve = await ctx.http().post(`/v1/admin/users/${learner.id}/instructor/approve`).set(admin.auth);
    expect(approve.status).toBe(200);
    expect(approve.body).toMatchObject({ role: 'INSTRUCTOR', instructorStatus: 'APPROVED' });
    expect(await ctx.prisma.auditLog.count({ where: { action: 'instructor.approve' } })).toBe(1);

    const again = await ctx.http().post(`/v1/admin/users/${learner.id}/instructor/approve`).set(admin.auth);
    expect(again.body.error.code).toBe('INSTRUCTOR_APPLICATION_NOT_PENDING');
  });

  it('admin password reset clears the password and signs the user out', async () => {
    const { admin, learner, learnerSession } = await setup();
    const res = await ctx.http().post(`/v1/admin/users/${learner.id}/reset-password`).set(admin.auth);
    expect(res.body).toEqual({ resetCodeSent: true });
    expect(ctx.otps.sent.at(-1)).toMatchObject({ to: 'learner@test.local', purpose: 'RESET_PASSWORD' });
    expect((await ctx.http().get('/v1/me').set(learnerSession.auth)).status).toBe(401);
    expect((await ctx.http().post('/v1/auth/login').send({ identifier: 'learner@test.local', password: PASSWORD, device: device() })).status).toBe(401);
  });
});
