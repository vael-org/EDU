import type { Locale, OtpChannel, OtpPurpose } from '@prisma/client';

export const NOTIFICATIONS_QUEUE = 'notifications';

export interface OtpJob {
  channel: OtpChannel;
  to: string;
  code: string;
  purpose: OtpPurpose;
  locale: Locale;
  ttlMinutes: number;
}

export interface EmailJob {
  to: string;
  subject: string;
  text: string;
  html?: string;
}
