import { Module } from '@nestjs/common';
import { InAppNotificationsModule } from '../notifications/in-app.module';
import { ApplicationsCleanupService } from './applications-cleanup.service';
import { AdminApplicationsController, InstructorsPublicController, MyApplicationController } from './applications.controller';
import { ApplicationsService } from './applications.service';
import { LecturerMail } from './lecturer-mail.service';

@Module({
  imports: [InAppNotificationsModule],
  controllers: [MyApplicationController, AdminApplicationsController, InstructorsPublicController],
  providers: [ApplicationsService, ApplicationsCleanupService, LecturerMail],
  exports: [ApplicationsService, LecturerMail],
})
export class ApplicationsModule {}
