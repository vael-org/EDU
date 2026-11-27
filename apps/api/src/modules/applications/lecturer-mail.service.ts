import { Inject, Injectable, Logger } from '@nestjs/common';
import { ENV, type Env } from '../../config/env';
import { NotificationDispatcher } from '../../infra/notifications/dispatcher.service';
import { PrismaService } from '../../infra/prisma/prisma.service';

/**
 * Emails to lecturers about their application and support requests, next to the in-app notification.
 * Sent after the change is saved; a failing mail queue is logged and never undoes or blocks the action.
 * Only to a verified email address (phone-only accounts get the in-app notification only).
 */
@Injectable()
export class LecturerMail {
  private readonly logger = new Logger(LecturerMail.name);

  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly prisma: PrismaService,
    private readonly dispatcher: NotificationDispatcher,
  ) {}

  async send(userId: string, subject: string, lines: string[], link: { label: string; path: string }) {
    try {
      const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { name: true, email: true, emailVerifiedAt: true } });
      if (!user?.email || !user.emailVerifiedAt) return;
      const url = `${this.env.WEB_URL.replace(/\/$/, '')}${link.path}`;
      const text = [`Hi ${user.name},`, '', ...lines, '', `${link.label}: ${url}`, '', 'EDU Support'].join('\n');
      const html = `<!doctype html><html lang="en"><body style="font-family:Arial,sans-serif;padding:24px;line-height:1.5">
<p>Hi ${escape(user.name)},</p>${lines.map((l) => `<p>${escape(l)}</p>`).join('')}
<p><a href="${escape(url)}" style="display:inline-block;background:#3229E0;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none">${escape(link.label)}</a></p>
<p style="color:#666">EDU Support</p></body></html>`;
      await this.dispatcher.sendEmail({ to: user.email, subject, text, html });
    } catch (e) {
      this.logger.warn(`Email "${subject}" not queued: ${(e as Error).message}`);
    }
  }
}

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
