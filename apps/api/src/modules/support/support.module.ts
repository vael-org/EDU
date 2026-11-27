import { Module } from '@nestjs/common';
import { ApplicationsModule } from '../applications/applications.module';
import { InAppNotificationsModule } from '../notifications/in-app.module';
import { AdminSupportController, SupportController } from './support.controller';
import { SupportService } from './support.service';

@Module({ imports: [InAppNotificationsModule, ApplicationsModule], controllers: [SupportController, AdminSupportController], providers: [SupportService] })
export class SupportModule {}
