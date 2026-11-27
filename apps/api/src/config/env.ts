import { z } from 'zod';

const bool = z.enum(['true', 'false']).transform((v) => v === 'true');
const csv = z
  .string()
  .default('')
  .transform((s) => s.split(',').map((x) => x.trim()).filter(Boolean));

export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().default(4000),
    CORS_ORIGINS: csv,
    TRUST_PROXY: bool.default(false),

    DATABASE_URL: z.string().min(1),
    REDIS_URL: z.string().default('redis://localhost:6379'),

    JWT_ACCESS_SECRET: z.string().min(32),
    JWT_ACCESS_TTL_SEC: z.coerce.number().int().positive().default(900),
    REFRESH_TTL_DAYS: z.coerce.number().int().positive().default(30),
    /** A rotated refresh token re-sent within this window (lost response on a flaky network) is not treated as theft. */
    REFRESH_REUSE_GRACE_SEC: z.coerce.number().int().min(0).default(30),
    MAX_ACTIVE_DEVICES: z.coerce.number().int().positive().default(2),

    OTP_SECRET: z.string().min(32),
    OTP_TTL_SEC: z.coerce.number().int().positive().default(300),
    OTP_RESEND_COOLDOWN_SEC: z.coerce.number().int().min(0).default(60),
    OTP_DAILY_LIMIT: z.coerce.number().int().positive().default(10),
    OTP_MAX_ATTEMPTS: z.coerce.number().int().positive().default(5),
    LOGIN_MAX_FAILURES: z.coerce.number().int().positive().default(10),

    GOOGLE_CLIENT_IDS: csv,
    APPLE_CLIENT_IDS: csv,

    S3_ENDPOINT: z.string().url(),
    S3_REGION: z.string().default('auto'),
    S3_BUCKET: z.string().min(1),
    /** Not publicly readable: CVs, certificates and sample videos of instructor applications. */
    S3_PRIVATE_BUCKET: z.string().min(1).default('edu-private'),
    S3_ACCESS_KEY_ID: z.string().min(1),
    S3_SECRET_ACCESS_KEY: z.string().min(1),
    S3_PUBLIC_BASE_URL: z.string().url(),
    S3_FORCE_PATH_STYLE: bool.default(false),

    MAIL_PROVIDER: z.enum(['smtp', 'resend']).default('smtp'),
    SMTP_URL: z.string().default('smtp://localhost:1025'),
    RESEND_API_KEY: z.string().optional(),
    MAIL_FROM: z.string().default('EDU <no-reply@edu.local>'),
    SMS_PROVIDER: z.enum(['console']).default('console'),

    SENTRY_DSN: z.string().optional(),
    SWAGGER_ENABLED: bool.default(true),
    /** Public web origin, used in certificate QR codes and links in emails. */
    WEB_URL: z.string().url().default('http://localhost:3000'),
    /** Demo mode: iDEAL and card payments are simulated (no external accounts). Must be false in production. */
    PAYMENTS_SIMULATED: bool.default(true),
  })
  .superRefine((env, ctx) => {
    if (env.MAIL_PROVIDER === 'resend' && !env.RESEND_API_KEY) {
      ctx.addIssue({ code: 'custom', path: ['RESEND_API_KEY'], message: 'Required when MAIL_PROVIDER=resend' });
    }
    if (env.NODE_ENV === 'production' && env.PAYMENTS_SIMULATED) {
      ctx.addIssue({ code: 'custom', path: ['PAYMENTS_SIMULATED'], message: 'Simulated payments cannot run in production' });
    }
    if (env.NODE_ENV === 'production' && env.JWT_ACCESS_SECRET.startsWith('change-me')) {
      ctx.addIssue({ code: 'custom', path: ['JWT_ACCESS_SECRET'], message: 'Set a real secret in production' });
    }
  });

export type Env = z.infer<typeof envSchema>;
export const ENV = Symbol('ENV');

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Invalid environment configuration:\n${lines}`);
  }
  return parsed.data;
}
