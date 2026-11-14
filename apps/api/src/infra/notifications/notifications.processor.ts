import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import { EmailJob, NOTIFICATIONS_QUEUE, OtpJob } from './notification.types';
import { otpMessage } from './templates';
import { MailTransport, SmsTransport } from './transports';

@Processor(NOTIFICATIONS_QUEUE, { concurrency: 10 })
export class NotificationsProcessor extends WorkerHost {
  private readonly logger = new Logger(NotificationsProcessor.name);

  constructor(
    private readonly mail: MailTransport,
    private readonly sms: SmsTransport,
  ) {
    super();
  }

  async process(job: Job) {
    switch (job.name) {
      case 'otp': {
        const d = job.data as OtpJob;
        const msg = otpMessage(d.locale, d.purpose, d.code, d.ttlMinutes);
        if (d.channel === 'SMS') await this.sms.send(d.to, msg.text);
        else await this.mail.send({ to: d.to, ...msg });
        return;
      }
      case 'email':
        await this.mail.send(job.data as EmailJob);
        return;
      default:
        this.logger.warn(`Unknown job ${job.name}`);
    }
  }
}
