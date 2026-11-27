import { Module } from '@nestjs/common';
import { ApplicationsModule } from '../applications/applications.module';
import { AuthModule } from '../auth/auth.module';
import { AccountService } from './account.service';
import { MeController } from './me.controller';

@Module({ imports: [AuthModule, ApplicationsModule], controllers: [MeController], providers: [AccountService] })
export class AccountModule {}
