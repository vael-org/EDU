import { Module } from '@nestjs/common';
import { ConfigModule } from './config/config.module';
import { NotificationsWorkerModule } from './infra/notifications/notifications.module';

/** Background jobs. Grows with transcoding (phase 3), payouts, reports… */
@Module({ imports: [ConfigModule, NotificationsWorkerModule] })
export class WorkerModule {}
