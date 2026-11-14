import { Inject, Injectable, Logger } from '@nestjs/common';
import nodemailer, { type Transporter } from 'nodemailer';
import { ENV, type Env } from '../../config/env';
import type { EmailJob } from './notification.types';

/** Swappable delivery adapters. Add SES / a Myanmar SMS gateway by implementing these. */
export abstract class MailTransport {
  abstract send(msg: EmailJob): Promise<void>;
}
export abstract class SmsTransport {
  abstract send(to: string, text: string): Promise<void>;
}

@Injectable()
export class SmtpMailTransport extends MailTransport {
  private readonly transporter: Transporter;
  constructor(@Inject(ENV) private readonly env: Env) {
    super();
    this.transporter = nodemailer.createTransport(env.SMTP_URL);
  }
  async send(msg: EmailJob) {
    await this.transporter.sendMail({ from: this.env.MAIL_FROM, ...msg });
  }
}

@Injectable()
export class ResendMailTransport extends MailTransport {
  constructor(@Inject(ENV) private readonly env: Env) {
    super();
  }
  async send(msg: EmailJob) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${this.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: this.env.MAIL_FROM, to: [msg.to], subject: msg.subject, text: msg.text, html: msg.html }),
    });
    if (!res.ok) throw new Error(`Resend failed: ${res.status} ${await res.text()}`);
  }
}

/** Development stand-in until a Myanmar SMS gateway is chosen. */
@Injectable()
export class ConsoleSmsTransport extends SmsTransport {
  private readonly logger = new Logger('SMS');
  async send(to: string, text: string) {
    this.logger.log(`to ${to}: ${text}`);
  }
}
