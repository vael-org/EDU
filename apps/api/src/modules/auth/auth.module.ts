import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { DevicesService } from './devices.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { OtpService } from './otp.service';
import { PasswordService } from './password.service';
import { SocialTokenVerifier } from './social-token.verifier';
import { TokenService } from './token.service';
import { UserPresenter } from './user.presenter';

@Module({
  imports: [JwtModule.register({})],
  controllers: [AuthController],
  providers: [AuthService, TokenService, OtpService, PasswordService, SocialTokenVerifier, DevicesService, UserPresenter, JwtAuthGuard],
  exports: [AuthService, TokenService, OtpService, PasswordService, DevicesService, UserPresenter, JwtAuthGuard, JwtModule],
})
export class AuthModule {}
