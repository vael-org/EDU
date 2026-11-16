import { createTestApp, createUser, device, login, PASSWORD, resetDb, TestContext } from './helpers';

describe('Device limit (e2e)', () => {
  let ctx: TestContext;
  beforeAll(async () => (ctx = await createTestApp()));
  afterAll(async () => ctx.close());
  beforeEach(async () => resetDb(ctx));

  it('allows 2 devices, refuses a 3rd, and lets the user replace one', async () => {
    await createUser(ctx, { email: 'd@test.local' });
    const phone = await login(ctx, 'd@test.local', device('IOS'));
    const tablet = await login(ctx, 'd@test.local', device('ANDROID'));

    const third = device('WEB');
    const refused = await ctx.http().post('/v1/auth/login').send({ identifier: 'd@test.local', password: PASSWORD, device: third });
    expect(refused.status).toBe(409);
    expect(refused.body.error.code).toBe('DEVICE_LIMIT_REACHED');
    expect(refused.body.error.details.maxDevices).toBe(2);
    expect(refused.body.error.details.devices).toHaveLength(2);
    const tabletId = refused.body.error.details.devices.find((d: { platform: string }) => d.platform === 'ANDROID').id;

    const replaced = await ctx.http().post('/v1/auth/login').send({ identifier: 'd@test.local', password: PASSWORD, device: third, replaceDeviceId: tabletId });
    expect(replaced.status).toBe(200);

    // the replaced device is signed out immediately; the other keeps working
    expect((await ctx.http().get('/v1/me').set(tablet.auth)).status).toBe(401);
    expect((await ctx.http().post('/v1/auth/refresh').send({ refreshToken: tablet.refreshToken })).status).toBe(401);
    expect((await ctx.http().get('/v1/me').set(phone.auth)).status).toBe(200);
  });

  it('signing in again on an already-active device does not use a slot', async () => {
    await createUser(ctx, { email: 'same@test.local' });
    const dev = device('IOS');
    await login(ctx, 'same@test.local', dev);
    await login(ctx, 'same@test.local', device('ANDROID'));
    const again = await login(ctx, 'same@test.local', dev);
    expect(again.accessToken).toBeDefined();
    expect(await ctx.prisma.device.count({ where: { revokedAt: null } })).toBe(2);
  });

  it('cannot use replaceDeviceId to sign out someone else’s device', async () => {
    await createUser(ctx, { email: 'mine@test.local' });
    await createUser(ctx, { email: 'theirs@test.local' });
    const theirs = await login(ctx, 'theirs@test.local');
    const theirDevice = await ctx.prisma.device.findFirstOrThrow({ where: { user: { email: 'theirs@test.local' } } });
    await login(ctx, 'mine@test.local');
    await login(ctx, 'mine@test.local');
    const res = await ctx.http().post('/v1/auth/login').send({ identifier: 'mine@test.local', password: PASSWORD, device: device(), replaceDeviceId: theirDevice.id });
    expect(res.status).toBe(409);
    expect((await ctx.http().get('/v1/me').set(theirs.auth)).status).toBe(200);
  });

  it('concurrent logins from two new devices cannot exceed the limit', async () => {
    await createUser(ctx, { email: 'race@test.local' });
    await login(ctx, 'race@test.local');
    const attempts = await Promise.all(
      [device('ANDROID'), device('WEB'), device('IOS')].map((d) =>
        ctx.http().post('/v1/auth/login').send({ identifier: 'race@test.local', password: PASSWORD, device: d }),
      ),
    );
    expect(attempts.filter((r) => r.status === 200)).toHaveLength(1);
    expect(await ctx.prisma.device.count({ where: { revokedAt: null } })).toBe(2);
  });

  it('many logins from new devices at once never answer with an error page', async () => {
    for (let round = 0; round < 3; round++) {
      const email = `crowd${round}@test.local`; // a fresh account each round, so the race for the free slots runs every time
      await createUser(ctx, { email });
      const attempts = await Promise.all(
        Array.from({ length: 8 }, () => ctx.http().post('/v1/auth/login').send({ identifier: email, password: PASSWORD, device: device('WEB') })),
      );
      const statuses = attempts.map((r) => r.status);
      // signed in, device limit reached, or "busy, try again": never a 500
      expect(statuses.every((s) => s === 200 || s === 409 || s === 503)).toBe(true);
      expect(attempts.filter((r) => r.status === 409).every((r) => r.body.error.code === 'DEVICE_LIMIT_REACHED')).toBe(true);
      expect(attempts.filter((r) => r.status === 503).every((r) => r.body.error.code === 'TRY_AGAIN' && r.headers['retry-after'] === '1')).toBe(true);
      expect(await ctx.prisma.device.count({ where: { user: { email }, revokedAt: null } })).toBeLessThanOrEqual(2);
    }
  });

  it('lists devices, marks the current one, and revokes another', async () => {
    await createUser(ctx, { email: 'list@test.local' });
    const a = await login(ctx, 'list@test.local', device('IOS'));
    const b = await login(ctx, 'list@test.local', device('ANDROID'));
    const list = await ctx.http().get('/v1/me/devices').set(a.auth);
    expect(list.body).toHaveLength(2);
    const other = list.body.find((d: { current: boolean }) => !d.current);
    expect(list.body.find((d: { current: boolean }) => d.current).platform).toBe('IOS');

    expect((await ctx.http().delete(`/v1/me/devices/${other.id}`).set(a.auth)).status).toBe(204);
    expect((await ctx.http().get('/v1/me').set(b.auth)).status).toBe(401);

    expect((await ctx.http().patch('/v1/me/devices/current').set(a.auth).send({ pushToken: 'fcm-token-123' })).status).toBe(204);
    const stored = await ctx.prisma.device.findFirstOrThrow({ where: { revokedAt: null } });
    expect(stored.pushToken).toBe('fcm-token-123');
  });
});
