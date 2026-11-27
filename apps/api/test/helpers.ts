import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { AuthProvider, Role } from '@prisma/client';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/bootstrap';
import { loadEnv } from '../src/config/env';
import { NotificationDispatcher } from '../src/infra/notifications/dispatcher.service';
import type { EmailJob, OtpJob } from '../src/infra/notifications/notification.types';
import { PrismaService } from '../src/infra/prisma/prisma.service';
import { RedisService } from '../src/infra/redis/redis.service';
import { StorageService } from '../src/infra/storage/storage.service';
import { PasswordService } from '../src/modules/auth/password.service';
import { SocialClaims, SocialTokenVerifier } from '../src/modules/auth/social-token.verifier';

/** Captures OTPs instead of queueing them, so tests can read the code. */
export class FakeDispatcher {
  sent: OtpJob[] = [];
  emails: EmailJob[] = [];
  async sendOtp(job: OtpJob) {
    this.sent.push(job);
  }
  async sendEmail(job: EmailJob) {
    this.emails.push(job);
  }
  lastCode(to: string): string {
    const job = [...this.sent].reverse().find((j) => j.to === to);
    if (!job) throw new Error(`No OTP sent to ${to}`);
    return job.code;
  }
}

/** Tokens look like "fake-token:<json claims>"; "fake-token:invalid" is rejected. */
export class FakeSocialVerifier {
  async verify(_provider: AuthProvider, idToken: string): Promise<SocialClaims> {
    const body = idToken.replace(/^fake-token:/, '');
    if (body.startsWith('invalid')) {
      const { AppException } = await import('../src/common/app-exception');
      throw new AppException('SOCIAL_TOKEN_INVALID', 401);
    }
    return JSON.parse(body);
  }
}
export const fakeIdToken = (c: SocialClaims) => `fake-token:${JSON.stringify(c)}`;

export class FakeStorage {
  objects = new Map<string, { body: Buffer; contentType: string }>();
  async putObject(key: string, body: Buffer, contentType: string) {
    this.objects.set(key, { body, contentType });
  }
  async deleteObject(key: string) {
    this.objects.delete(key);
  }
  publicUrl(key: string | null | undefined) {
    return key ? `https://cdn.test/${key}` : null;
  }
  privateObjects = new Map<string, { body: Buffer; contentType: string }>();
  async putPrivate(key: string, body: Buffer, contentType: string) {
    this.privateObjects.set(key, { body, contentType });
  }
  async getPrivate(key: string) {
    const { Readable } = await import('node:stream');
    const o = this.privateObjects.get(key);
    // Same error name as S3 ("NoSuchKey") so the API's handling of a missing object is tested.
    if (!o) throw Object.assign(new Error(`No private object ${key}`), { name: 'NoSuchKey' });
    return Readable.from(o.body);
  }
  async deletePrivate(key: string) {
    this.privateObjects.delete(key);
  }
  async copyPrivateToPublic(privateKey: string, publicKey: string, contentType: string) {
    const o = this.privateObjects.get(privateKey);
    if (!o) throw Object.assign(new Error(`No private object ${privateKey}`), { name: 'NoSuchKey' });
    this.objects.set(publicKey, { body: o.body, contentType });
  }
}

export interface TestContext {
  app: INestApplication;
  http: () => ReturnType<typeof request>;
  prisma: PrismaService;
  otps: FakeDispatcher;
  storage: FakeStorage;
  passwords: PasswordService;
  close: () => Promise<void>;
}

export async function createTestApp(): Promise<TestContext> {
  const otps = new FakeDispatcher();
  const storage = new FakeStorage();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(NotificationDispatcher)
    .useValue(otps)
    .overrideProvider(StorageService)
    .useValue(storage)
    .overrideProvider(SocialTokenVerifier)
    .useValue(new FakeSocialVerifier())
    .compile();

  const app = moduleRef.createNestApplication({ logger: ['error'] });
  configureApp(app, loadEnv());
  await app.init();

  const prisma = app.get(PrismaService);
  return {
    app,
    http: () => request(app.getHttpServer()),
    prisma,
    otps,
    storage,
    passwords: app.get(PasswordService),
    close: () => app.close(),
  };
}

/** Wipes every table (and the login-failure counters in the test Redis DB). */
export async function resetDb(ctx: TestContext) {
  const tables = await ctx.prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  await ctx.prisma.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(', ')} CASCADE`);
  await ctx.app.get(RedisService).flushdb();
  ctx.otps.sent = [];
  ctx.otps.emails = [];
}

let counter = 0;
export const device = (platform: 'IOS' | 'ANDROID' | 'WEB' = 'IOS', key?: string) => ({
  deviceKey: key ?? `test-device-${++counter}-${Date.now()}`,
  platform,
  name: `Test ${platform}`,
});

export const PASSWORD = 'Password123';

/** Creates a verified user directly in the database. */
export async function createUser(ctx: TestContext, opts: { email?: string; phone?: string; role?: Role; name?: string } = {}) {
  const email = opts.email ?? (opts.phone ? undefined : `user${++counter}@test.local`);
  return ctx.prisma.user.create({
    data: {
      name: opts.name ?? 'Test User',
      email,
      emailVerifiedAt: email ? new Date() : null,
      phone: opts.phone,
      phoneVerifiedAt: opts.phone ? new Date() : null,
      role: opts.role ?? 'LEARNER',
      passwordHash: await ctx.passwords.hash(PASSWORD),
    },
  });
}

/** Logs in and returns tokens + an authorized request helper. */
export async function login(ctx: TestContext, identifier: string, dev = device()) {
  const res = await ctx.http().post('/v1/auth/login').send({ identifier, password: PASSWORD, device: dev });
  if (res.status !== 200) throw new Error(`login failed: ${res.status} ${JSON.stringify(res.body)}`);
  const { accessToken, refreshToken } = res.body.tokens as { accessToken: string; refreshToken: string };
  return { accessToken, refreshToken, user: res.body.user, device: dev, auth: { Authorization: `Bearer ${accessToken}` } };
}
