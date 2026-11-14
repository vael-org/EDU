import { Global, Module } from '@nestjs/common';
import { NotificationsController } from './notifications.controller';
import { InAppNotifications } from './notifications.service';

@Global()
@Module({ controllers: [NotificationsController], providers: [InAppNotifications], exports: [InAppNotifications] })
export class InAppNotificationsModule {}
