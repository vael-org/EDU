import { createTestApp, createUser, device, fakeIdToken, login, PASSWORD, resetDb, TestContext } from './helpers';

describe('Auth (e2e)', () => {
  let ctx: TestContext;
  beforeAll(async () => (ctx = await createTestApp()));
  afterAll(async () => ctx.close());
  beforeEach(async () => resetDb(ctx));

  describe('register → verify OTP', () => {
    it('registers with email, verifies the code and signs in', async () => {
      const reg = await ctx.http().post('/v1/auth/register').send({ identifier: 'New@Example.com', password: 'abc12345', name: 'New User' });
      expect(reg.status).toBe(201);
      expect(reg.body).toMatchObject({ channel: 'EMAIL', destination: 'n***w@example.com' });

      // not verified yet → password login refused
      const early = await ctx.http().post('/v1/auth/login').send({ identifier: 'new@example.com', password: 'abc12345', device: device() });
      expect(early.status).toBe(403);
      expect(early.body.error.code).toBe('ACCOUNT_NOT_VERIFIED');

      const code = ctx.otps.lastCode('new@example.com');
      const verify = await ctx.http().post('/v1/auth/verify-otp').send({ identifier: 'new@example.com', code, device: device() });
      expect(verify.status).toBe(200);
      expect(verify.body.user).toMatchObject({ email: 'new@example.com', emailVerified: true, role: 'LEARNER', hasPassword: true });
      expect(verify.body.tokens.accessToken).toBeDefined();
      expect(verify.body.user.passwordHash).toBeUndefined();

      const me = await ctx.http().get('/v1/me').set('Authorization', `Bearer ${verify.body.tokens.accessToken}`);
      expect(me.status).toBe(200);
      expect(me.body.name).toBe('New User');
    });

    it('registers with a Myanmar phone number in local format and sends an SMS', async () => {
      const reg = await ctx.http().post('/v1/auth/register').send({ identifier: '09 781 234 567', password: 'abc12345', name: 'Ma Su', locale: 'MY' });
      expect(reg.status).toBe(201);
      expect(reg.body.channel).toBe('SMS');
      expect(ctx.otps.sent[0]).toMatchObject({ to: '+959781234567', channel: 'SMS', locale: 'MY', purpose: 'REGISTER' });
    });

    it('refuses to register a verified email again', async () => {
      await createUser(ctx, { email: 'taken@test.local' });
      const res = await ctx.http().post('/v1/auth/register').send({ identifier: 'taken@test.local', password: 'abc12345', name: 'X' });
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('ACCOUNT_EXISTS');
    });

    it('validates input with field-level errors', async () => {
      const res = await ctx.http().post('/v1/auth/register').send({ identifier: 'nope', password: 'short', name: '' });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_FAILED');
      const paths = res.body.error.details.fields.map((f: { path: string }) => f.path);
      expect(paths).toEqual(expect.arrayContaining(['identifier', 'password', 'name']));
    });

    it('locks a code after too many wrong attempts', async () => {
      await ctx.http().post('/v1/auth/register').send({ identifier: 'a@test.local', password: 'abc12345', name: 'A' });
      const code = ctx.otps.lastCode('a@test.local');
      const wrong = code === '000000' ? '111111' : '000000';
      for (let i = 0; i < 5; i++) {
        const r = await ctx.http().post('/v1/auth/verify-otp').send({ identifier: 'a@test.local', code: wrong, device: device() });
        expect(r.body.error.code).toBe('OTP_INVALID');
      }
      const locked = await ctx.http().post('/v1/auth/verify-otp').send({ identifier: 'a@test.local', code, device: device() });
      expect(locked.body.error.code).toBe('OTP_TOO_MANY_ATTEMPTS');
    });

    it('enforces a resend cooldown', async () => {
      await ctx.http().post('/v1/auth/register').send({ identifier: 'b@test.local', password: 'abc12345', name: 'B' });
      const resend = await ctx.http().post('/v1/auth/otp/send').send({ identifier: 'b@test.local', purpose: 'REGISTER' });
      expect(resend.status).toBe(429);
      expect(resend.body.error.code).toBe('OTP_COOLDOWN');
      expect(resend.body.error.details.retryAfterSec).toBeGreaterThan(0);
    });

    it('a code works only once', async () => {
      await ctx.http().post('/v1/auth/register').send({ identifier: 'c@test.local', password: 'abc12345', name: 'C' });
      const code = ctx.otps.lastCode('c@test.local');
      expect((await ctx.http().post('/v1/auth/verify-otp').send({ identifier: 'c@test.local', code, device: device() })).status).toBe(200);
      const again = await ctx.http().post('/v1/auth/verify-otp').send({ identifier: 'c@test.local', code, device: device() });
      expect(again.body.error.code).toBe('OTP_EXPIRED');
    });
  });

  describe('login', () => {
    it('logs in with email (case-insensitive) and with phone', async () => {
      await createUser(ctx, { email: 'mix@test.local' });
      await createUser(ctx, { phone: '+959790000001' });
      expect((await login(ctx, 'MIX@test.local')).user.email).toBe('mix@test.local');
      expect((await login(ctx, '09790000001')).user.phone).toBe('+959790000001');
    });

    it('gives the same error for unknown accounts and wrong passwords', async () => {
      await createUser(ctx, { email: 'x@test.local' });
      const wrong = await ctx.http().post('/v1/auth/login').send({ identifier: 'x@test.local', password: 'nope1234', device: device() });
      const unknown = await ctx.http().post('/v1/auth/login').send({ identifier: 'ghost@test.local', password: 'nope1234', device: device() });
      expect(wrong.status).toBe(401);
      expect(unknown.status).toBe(401);
      expect(wrong.body).toEqual(unknown.body);
    });

    it('locks the account temporarily after repeated failures', async () => {
      await createUser(ctx, { email: 'brute@test.local' });
      for (let i = 0; i < 10; i++) {
        await ctx.http().post('/v1/auth/login').send({ identifier: 'brute@test.local', password: 'wrong123', device: device() });
      }
      const res = await ctx.http().post('/v1/auth/login').send({ identifier: 'brute@test.local', password: PASSWORD, device: device() });
      expect(res.status).toBe(429);
    });

    it('supports passwordless login with a LOGIN code', async () => {
      await createUser(ctx, { phone: '+959790000002' });
      const send = await ctx.http().post('/v1/auth/otp/send').send({ identifier: '09790000002', purpose: 'LOGIN' });
      expect(send.status).toBe(202);
      const code = ctx.otps.lastCode('+959790000002');
      const res = await ctx.http().post('/v1/auth/login/otp').send({ identifier: '09790000002', code, device: device('ANDROID') });
      expect(res.status).toBe(200);
      expect(res.body.user.phone).toBe('+959790000002');
    });

    it('does not reveal whether an account exists when sending codes', async () => {
      const res = await ctx.http().post('/v1/auth/otp/send').send({ identifier: 'nobody@test.local', purpose: 'LOGIN' });
      expect(res.status).toBe(202);
      expect(res.body).toEqual({ accepted: true });
      expect(ctx.otps.sent).toHaveLength(0);
    });
  });

  describe('tokens', () => {
    it('rotates refresh tokens and detects reuse of an old one', async () => {
      await createUser(ctx, { email: 'r@test.local' });
      const s = await login(ctx, 'r@test.local');

      const r1 = await ctx.http().post('/v1/auth/refresh').send({ refreshToken: s.refreshToken });
      expect(r1.status).toBe(200);
      expect(r1.body.refreshToken).not.toBe(s.refreshToken);

      // simulate the stolen old token being used after the grace window
      await ctx.prisma.session.updateMany({ where: { rotatedAt: { not: null } }, data: { rotatedAt: new Date(Date.now() - 60_000) } });
      const reuse = await ctx.http().post('/v1/auth/refresh').send({ refreshToken: s.refreshToken });
      expect(reuse.status).toBe(401);
      expect(reuse.body.error.code).toBe('REFRESH_TOKEN_REUSED');

      // the whole login is now revoked, including the legitimately rotated token
      const after = await ctx.http().post('/v1/auth/refresh').send({ refreshToken: r1.body.refreshToken });
      expect(after.status).toBe(401);
      const me = await ctx.http().get('/v1/me').set('Authorization', `Bearer ${r1.body.accessToken}`);
      expect(me.status).toBe(401);
    });

    it('tolerates a retried refresh within the grace window (lost response on slow networks)', async () => {
      await createUser(ctx, { email: 'g@test.local' });
      const s = await login(ctx, 'g@test.local');
      const r1 = await ctx.http().post('/v1/auth/refresh').send({ refreshToken: s.refreshToken });
      const retry = await ctx.http().post('/v1/auth/refresh').send({ refreshToken: s.refreshToken });
      expect(retry.status).toBe(200);
      expect(r1.status).toBe(200);
      // once the grace window has passed, only the newest token is valid
      await ctx.prisma.session.updateMany({ where: { rotatedAt: { not: null } }, data: { rotatedAt: new Date(Date.now() - 60_000) } });
      const latest = await ctx.http().post('/v1/auth/refresh').send({ refreshToken: retry.body.refreshToken });
      expect(latest.status).toBe(200);
      const stale = await ctx.http().post('/v1/auth/refresh').send({ refreshToken: r1.body.refreshToken });
      expect(stale.body.error.code).toBe('REFRESH_TOKEN_REUSED');
    });

    it('rejects missing, malformed and tampered access tokens', async () => {
      expect((await ctx.http().get('/v1/me')).status).toBe(401);
      expect((await ctx.http().get('/v1/me').set('Authorization', 'Bearer abc')).status).toBe(401);
      await createUser(ctx, { email: 't@test.local' });
      const s = await login(ctx, 't@test.local');
      const [h, p, sig] = s.accessToken.split('.');
      const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(p!, 'base64url').toString()), role: 'ADMIN' })).toString('base64url');
      expect((await ctx.http().get('/v1/me').set('Authorization', `Bearer ${h}.${forged}.${sig}`)).status).toBe(401);
    });

    it('logout ends the session and frees the device slot', async () => {
      await createUser(ctx, { email: 'lo@test.local' });
      const s = await login(ctx, 'lo@test.local');
      expect((await ctx.http().post('/v1/auth/logout').set(s.auth)).status).toBe(204);
      expect((await ctx.http().get('/v1/me').set(s.auth)).status).toBe(401);
      expect((await ctx.http().post('/v1/auth/refresh').send({ refreshToken: s.refreshToken })).status).toBe(401);
      expect(await ctx.prisma.device.count({ where: { revokedAt: null } })).toBe(0);
    });
  });

  describe('password reset', () => {
    it('resets with a code and signs out every device', async () => {
      await createUser(ctx, { email: 'fp@test.local' });
      const s = await login(ctx, 'fp@test.local');

      expect((await ctx.http().post('/v1/auth/password/forgot').send({ identifier: 'fp@test.local' })).status).toBe(202);
      const code = ctx.otps.lastCode('fp@test.local');
      const reset = await ctx.http().post('/v1/auth/password/reset').send({ identifier: 'fp@test.local', code, newPassword: 'newpass123' });
      expect(reset.status).toBe(204);

      expect((await ctx.http().get('/v1/me').set(s.auth)).status).toBe(401);
      const old = await ctx.http().post('/v1/auth/login').send({ identifier: 'fp@test.local', password: PASSWORD, device: device() });
      expect(old.status).toBe(401);
      const fresh = await ctx.http().post('/v1/auth/login').send({ identifier: 'fp@test.local', password: 'newpass123', device: device() });
      expect(fresh.status).toBe(200);
    });
  });

  describe('social login', () => {
    it('creates an account on first Google sign-in and reuses it after', async () => {
      const idToken = fakeIdToken({ sub: 'g-123', email: 'gal@gmail.com', emailVerified: true, name: 'Gal' });
      const first = await ctx.http().post('/v1/auth/social').send({ provider: 'GOOGLE', idToken, device: device() });
      expect(first.status).toBe(200);
      expect(first.body.user).toMatchObject({ email: 'gal@gmail.com', emailVerified: true, hasPassword: false, name: 'Gal' });
      const second = await ctx.http().post('/v1/auth/social').send({ provider: 'GOOGLE', idToken, device: device() });
      expect(second.body.user.id).toBe(first.body.user.id);
    });

    it('links to an existing verified account with the same email', async () => {
      const existing = await createUser(ctx, { email: 'link@test.local' });
      const idToken = fakeIdToken({ sub: 'apple-1', email: 'link@test.local', emailVerified: true, name: null });
      const res = await ctx.http().post('/v1/auth/social').send({ provider: 'APPLE', idToken, device: device() });
      expect(res.body.user.id).toBe(existing.id);
      expect(res.body.user.hasPassword).toBe(true);
    });

    it('drops the password of an unverified squatter account when the real owner signs in', async () => {
      await ctx.http().post('/v1/auth/register').send({ identifier: 'victim@test.local', password: 'attacker1', name: 'Squatter' });
      const idToken = fakeIdToken({ sub: 'g-victim', email: 'victim@test.local', emailVerified: true, name: 'Victim' });
      const res = await ctx.http().post('/v1/auth/social').send({ provider: 'GOOGLE', idToken, device: device() });
      expect(res.body.user.hasPassword).toBe(false);
      const attacker = await ctx.http().post('/v1/auth/login').send({ identifier: 'victim@test.local', password: 'attacker1', device: device() });
      expect(attacker.status).toBe(401);
    });

    it('rejects invalid identity tokens', async () => {
      const res = await ctx.http().post('/v1/auth/social').send({ provider: 'GOOGLE', idToken: 'fake-token:invalid-signature', device: device() });
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('SOCIAL_TOKEN_INVALID');
    });
  });
});
