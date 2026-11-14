import { Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  ForgotPasswordSchema,
  LoginSchema,
  OtpLoginSchema,
  RefreshTokenSchema,
  RegisterSchema,
  ResetPasswordSchema,
  SendOtpSchema,
  SocialLoginSchema,
  VerifyOtpSchema,
} from '@edu/shared';
import type { z } from 'zod';
import { Authenticated, AuthUser, CurrentUser, Public, ReqContext, RequestContext } from '../../common/decorators/auth';
import { ZBody } from '../../common/decorators/zod';
import { AuthService } from './auth.service';

/** Tighter per-IP limit for credential and OTP endpoints. */
const STRICT = { default: { limit: 10, ttl: 60_000 } };

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('register')
  @Public()
  @Throttle(STRICT)
  @ApiOperation({ summary: 'Register with email or phone; sends a verification code' })
  register(@ZBody(RegisterSchema) body: z.output<typeof RegisterSchema>, @ReqContext() ctx: RequestContext) {
    return this.auth.register(body, ctx);
  }

  @Post('verify-otp')
  @Public()
  @Throttle(STRICT)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify the registration code; signs the user in' })
  verifyOtp(@ZBody(VerifyOtpSchema) body: z.output<typeof VerifyOtpSchema>, @ReqContext() ctx: RequestContext) {
    return this.auth.verifyRegistration(body, ctx);
  }

  @Post('otp/send')
  @Public()
  @Throttle(STRICT)
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ summary: 'Send or resend a code (REGISTER, LOGIN, RESET_PASSWORD). Same response whether or not the account exists.' })
  async sendOtp(@ZBody(SendOtpSchema) body: z.output<typeof SendOtpSchema>, @ReqContext() ctx: RequestContext) {
    await this.auth.sendOtp(body, ctx);
    return { accepted: true };
  }

  @Post('login')
  @Public()
  @Throttle(STRICT)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Password login. 409 DEVICE_LIMIT_REACHED lists devices; retry with replaceDeviceId.' })
  login(@ZBody(LoginSchema) body: z.output<typeof LoginSchema>, @ReqContext() ctx: RequestContext) {
    return this.auth.login(body, ctx);
  }

  @Post('login/otp')
  @Public()
  @Throttle(STRICT)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Passwordless login with a LOGIN code' })
  loginOtp(@ZBody(OtpLoginSchema) body: z.output<typeof OtpLoginSchema>, @ReqContext() ctx: RequestContext) {
    return this.auth.loginWithOtp(body, ctx);
  }

  @Post('social')
  @Public()
  @Throttle(STRICT)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Sign in with a Google or Apple ID token' })
  social(@ZBody(SocialLoginSchema) body: z.output<typeof SocialLoginSchema>, @ReqContext() ctx: RequestContext) {
    return this.auth.socialLogin(body, ctx);
  }

  @Post('refresh')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Exchange a refresh token for a new token pair (rotation)' })
  refresh(@ZBody(RefreshTokenSchema) body: z.output<typeof RefreshTokenSchema>, @ReqContext() ctx: RequestContext) {
    return this.auth.refresh(body.refreshToken, ctx);
  }

  @Post('logout')
  @Authenticated()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Sign out this device' })
  async logout(@CurrentUser() user: AuthUser) {
    await this.auth.logout(user.deviceId);
  }

  @Post('password/forgot')
  @Public()
  @Throttle(STRICT)
  @HttpCode(HttpStatus.ACCEPTED)
  async forgot(@ZBody(ForgotPasswordSchema) body: z.output<typeof ForgotPasswordSchema>, @ReqContext() ctx: RequestContext) {
    await this.auth.forgotPassword(body.identifier, ctx);
    return { accepted: true };
  }

  @Post('password/reset')
  @Public()
  @Throttle(STRICT)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Reset password with a RESET_PASSWORD code; signs out all devices' })
  async reset(@ZBody(ResetPasswordSchema) body: z.output<typeof ResetPasswordSchema>) {
    await this.auth.resetPassword(body);
  }
}
