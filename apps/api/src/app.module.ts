import { ThrottlerStorageRedisService } from '@nest-lab/throttler-storage-redis';
import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { ConfigModule } from './config/config.module';
import { ENV, type Env } from './config/env';
import { NotificationsModule } from './infra/notifications/notifications.module';
import { PrismaModule } from './infra/prisma/prisma.module';
import { RedisModule } from './infra/redis/redis.module';
import { RedisService } from './infra/redis/redis.service';
import { StorageModule } from './infra/storage/storage.module';
import { AccountModule } from './modules/account/account.module';
import { AdminModule } from './modules/admin/admin.module';
import { AuditModule } from './modules/audit/audit.module';
import { AuthModule } from './modules/auth/auth.module';
import { JwtAuthGuard } from './modules/auth/guards/jwt-auth.guard';
import { RolesGuard } from './modules/auth/guards/roles.guard';
import { HealthModule } from './modules/health/health.module';
import { ChatModule } from './modules/chat/chat.module';
import { ReportsModule } from './modules/reports/reports.module';
import { ApplicationsModule } from './modules/applications/applications.module';
import { SupportModule } from './modules/support/support.module';
import { CatalogModule } from './modules/catalog/catalog.module';
import { CommerceModule } from './modules/commerce/commerce.module';
import { EngagementModule } from './modules/engagement/engagement.module';
import { InstructorModule } from './modules/instructor/instructor.module';
import { LearningModule } from './modules/learning/learning.module';
import { InAppNotificationsModule } from './modules/notifications/in-app.module';

@Module({
  imports: [
    ConfigModule,
    PrismaModule,
    RedisModule,
    StorageModule,
    NotificationsModule,
    AuditModule,
    ThrottlerModule.forRootAsync({
      inject: [ENV, RedisService],
      useFactory: (env: Env, redis: RedisService) => ({
        throttlers: [{ name: 'default', ttl: 60_000, limit: 120 }],
        storage: new ThrottlerStorageRedisService(redis),
        skipIf: () => env.NODE_ENV === 'test',
      }),
    }),
    AuthModule,
    InAppNotificationsModule,
    CatalogModule,
    CommerceModule,
    LearningModule,
    EngagementModule,
    InstructorModule,
    ReportsModule,
    ChatModule,
    ApplicationsModule,
    SupportModule,
    AccountModule,
    AdminModule,
    HealthModule,
  ],
  providers: [
    // Order matters: rate limit → authenticate → authorize
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useExisting: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule {}
