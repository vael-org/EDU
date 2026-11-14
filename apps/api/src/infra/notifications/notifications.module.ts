import { BullModule } from '@nestjs/bullmq';
import { Global, Module } from '@nestjs/common';
import { ENV, type Env } from '../../config/env';
import { redisOptionsFromUrl } from '../../common/utils/redis-url';
import { NotificationDispatcher } from './dispatcher.service';
import { NOTIFICATIONS_QUEUE } from './notification.types';
import { NotificationsProcessor } from './notifications.processor';
import { ConsoleSmsTransport, MailTransport, ResendMailTransport, SmsTransport, SmtpMailTransport } from './transports';

const queueRoot = [
  BullModule.forRootAsync({
    inject: [ENV],
    useFactory: (env: Env) => ({ connection: redisOptionsFromUrl(env.REDIS_URL), prefix: 'edu' }),
  }),
  BullModule.registerQueue({ name: NOTIFICATIONS_QUEUE }),
];

/** Imported by the API: enqueue only. */
@Global()
@Module({ imports: queueRoot, providers: [NotificationDispatcher], exports: [NotificationDispatcher] })
export class NotificationsModule {}

/** Imported by the worker: consumes the queue and delivers. */
@Module({
  imports: queueRoot,
  providers: [
    NotificationsProcessor,
    {
      provide: MailTransport,
      inject: [ENV],
      useFactory: (env: Env) => (env.MAIL_PROVIDER === 'resend' ? new ResendMailTransport(env) : new SmtpMailTransport(env)),
    },
    { provide: SmsTransport, useClass: ConsoleSmsTransport },
  ],
})
export class NotificationsWorkerModule {}
