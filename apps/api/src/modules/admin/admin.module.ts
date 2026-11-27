import { Module } from '@nestjs/common';
import { ApplicationsModule } from '../applications/applications.module';
import { AuthModule } from '../auth/auth.module';
import { AdminCommerceController } from './admin-commerce.controller';
import { AdminCommerceService } from './admin-commerce.service';
import { AdminReportsService } from './admin-reports.service';
import { AdminUsersController } from './admin-users.controller';
import { AdminUsersService } from './admin-users.service';

@Module({ imports: [AuthModule, ApplicationsModule], controllers: [AdminUsersController, AdminCommerceController], providers: [AdminUsersService, AdminCommerceService, AdminReportsService] })
export class AdminModule {}
