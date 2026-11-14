import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { EmailJob, NOTIFICATIONS_QUEUE, OtpJob } from './notification.types';

/**
 * Producer side: the API only enqueues. The worker process (src/worker.ts)
 * renders and delivers, with retries, so slow providers never block requests.
 */
@Injectable()
export class NotificationDispatcher {
  constructor(@InjectQueue(NOTIFICATIONS_QUEUE) private readonly queue: Queue) {}

  async sendOtp(job: OtpJob) {
    // removeOnComplete: don't keep plaintext codes in Redis after delivery
    await this.queue.add('otp', job, {
      attempts: 4,
      backoff: { type: 'exponential', delay: 2000 },
      removeOnComplete: true,
      removeOnFail: { age: 3600 },
    });
  }

  async sendEmail(job: EmailJob) {
    await this.queue.add('email', job, {
      attempts: 5,
      backoff: { type: 'exponential', delay: 5000 },
      removeOnComplete: 1000,
      removeOnFail: 5000,
    });
  }
}
