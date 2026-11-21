import { createTestApp, createUser, device, login, PASSWORD, resetDb, TestContext } from './helpers';

const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a4f00000000049454e44ae426082', 'hex');

describe('Account (e2e)', () => {
  let ctx: TestContext;
  beforeAll(async () => (ctx = await createTestApp()));
  afterAll(async () => ctx.close());
  beforeEach(async () => resetDb(ctx));

  it('updates the profile', async () => {
    await createUser(ctx, { email: 'p@test.local' });
    const s = await login(ctx, 'p@test.local');
    const res = await ctx.http().patch('/v1/me').set(s.auth).send({ name: 'Sanne de Vries', locale: 'NL' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ name: 'Sanne de Vries', locale: 'NL' });
    // the old Burmese setting is no longer offered
    expect((await ctx.http().patch('/v1/me').set(s.auth).send({ locale: 'MY' })).status).toBe(400);
  });

  it('uploads an avatar and rejects non-images', async () => {
    await createUser(ctx, { email: 'av@test.local' });
    const s = await login(ctx, 'av@test.local');
    const ok = await ctx.http().post('/v1/me/avatar').set(s.auth).attach('file', PNG, { filename: 'me.png', contentType: 'image/png' });
    expect(ok.status).toBe(201);
    expect(ok.body.avatarUrl).toMatch(/^https:\/\/cdn\.test\/avatars\/.+\.png$/);
    expect(ctx.storage.objects.size).toBe(1);

    const fake = await ctx.http().post('/v1/me/avatar').set(s.auth).attach('file', Buffer.from('<svg onload=alert(1)>'), { filename: 'x.png', contentType: 'image/png' });
    expect(fake.status).toBe(400);
    expect(fake.body.error.code).toBe('INVALID_FILE');

    const second = await ctx.http().post('/v1/me/avatar').set(s.auth).attach('file', PNG, { filename: 'me2.png', contentType: 'image/png' });
    expect(second.status).toBe(201);
    expect(ctx.storage.objects.size).toBe(1); // old avatar removed
  });

  it('changing the password signs out other devices but keeps this one', async () => {
    await createUser(ctx, { email: 'cp@test.local' });
    const here = await login(ctx, 'cp@test.local', device('IOS'));
    const other = await login(ctx, 'cp@test.local', device('ANDROID'));

    const wrong = await ctx.http().post('/v1/me/password').set(here.auth).send({ currentPassword: 'nope', newPassword: 'newpass123' });
    expect(wrong.body.error.code).toBe('PASSWORD_INCORRECT');

    const res = await ctx.http().post('/v1/me/password').set(here.auth).send({ currentPassword: PASSWORD, newPassword: 'newpass123' });
    expect(res.status).toBe(200);
    expect((await ctx.http().get('/v1/me').set(other.auth)).status).toBe(401);
    expect((await ctx.http().get('/v1/me').set(here.auth)).status).toBe(401); // old token version
    expect((await ctx.http().get('/v1/me').set('Authorization', `Bearer ${res.body.accessToken}`)).status).toBe(200);
  });

  it('changes email after verifying the new address', async () => {
    await createUser(ctx, { email: 'old@test.local' });
    await createUser(ctx, { email: 'used@test.local' });
    const s = await login(ctx, 'old@test.local');

    const taken = await ctx.http().post('/v1/me/contact/request').set(s.auth).send({ identifier: 'used@test.local' });
    expect(taken.body.error.code).toBe('CONTACT_IN_USE');

    await ctx.http().post('/v1/me/contact/request').set(s.auth).send({ identifier: 'new@test.local' });
    const code = ctx.otps.lastCode('new@test.local');
    const res = await ctx.http().post('/v1/me/contact/verify').set(s.auth).send({ identifier: 'new@test.local', code });
    expect(res.body).toMatchObject({ email: 'new@test.local', emailVerified: true });
  });

  it('deletes the account: anonymized, signed out, cannot log in, email reusable', async () => {
    const user = await createUser(ctx, { email: 'bye@test.local' });
    const s = await login(ctx, 'bye@test.local');

    expect((await ctx.http().delete('/v1/me').set(s.auth).send({ confirm: 'DELETE', password: 'wrong' })).status).toBe(400);
    expect((await ctx.http().delete('/v1/me').set(s.auth).send({ confirm: 'DELETE', password: PASSWORD })).status).toBe(204);

    const row = await ctx.prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(row).toMatchObject({ status: 'DELETED', email: null, phone: null, passwordHash: null, name: 'Deleted user' });
    expect((await ctx.http().get('/v1/me').set(s.auth)).status).toBe(401);

    const reg = await ctx.http().post('/v1/auth/register').send({ identifier: 'bye@test.local', password: 'abc12345', name: 'Back' });
    expect(reg.status).toBe(201);
  });

  it('serves a forced-update check', async () => {
    await ctx.prisma.appVersionPolicy.create({ data: { platform: 'IOS', minVersion: '1.2.0', latestVersion: '1.4.0', storeUrl: 'https://apps.apple.com/x' } });
    const old = await ctx.http().get('/v1/app-version?platform=IOS&version=1.1.9');
    expect(old.body).toMatchObject({ updateRequired: true, updateAvailable: true });
    const cur = await ctx.http().get('/v1/app-version?platform=IOS&version=1.4.0');
    expect(cur.body).toMatchObject({ updateRequired: false, updateAvailable: false });
  });
});
