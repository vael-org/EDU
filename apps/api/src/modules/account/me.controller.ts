import { Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  ChangePasswordSchema,
  ContactChangeRequestSchema,
  ContactChangeVerifySchema,
  DeleteAccountSchema,
  InstructorApplicationSchema,
  UpdateCurrentDeviceSchema,
  UpdateProfileSchema,
} from '@edu/shared';
import type { z } from 'zod';
import { Authenticated, AuthUser, CurrentUser, ReqContext, RequestContext, Roles } from '../../common/decorators/auth';
import { ZBody } from '../../common/decorators/zod';
import { DevicesService } from '../auth/devices.service';
import { AccountService, AVATAR_MAX_BYTES } from './account.service';

@ApiTags('me')
@Controller('me')
@Authenticated()
export class MeController {
  constructor(
    private readonly account: AccountService,
    private readonly devices: DevicesService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'getProfile' })
  profile(@CurrentUser() user: AuthUser) {
    return this.account.getProfile(user.id);
  }

  @Patch()
  @ApiOperation({ summary: 'updateProfile (name, locale)' })
  update(@CurrentUser() user: AuthUser, @ZBody(UpdateProfileSchema) body: z.output<typeof UpdateProfileSchema>) {
    return this.account.updateProfile(user.id, body);
  }

  @Post('avatar')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: AVATAR_MAX_BYTES, files: 1 } }))
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', properties: { file: { type: 'string', format: 'binary' } } } })
  @ApiOperation({ summary: 'uploadAvatar (JPEG/PNG/WebP, max 5 MB)' })
  avatar(@CurrentUser() user: AuthUser, @UploadedFile() file?: Express.Multer.File) {
    return this.account.uploadAvatar(user.id, file);
  }

  @Post('password')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'changePassword; signs out other devices and returns new tokens for this one' })
  changePassword(
    @CurrentUser() user: AuthUser,
    @ZBody(ChangePasswordSchema) body: z.output<typeof ChangePasswordSchema>,
    @ReqContext() ctx: RequestContext,
  ) {
    return this.account.changePassword(user, body, ctx);
  }

  @Post('contact/request')
  @HttpCode(HttpStatus.ACCEPTED)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Send a code to a new email/phone' })
  requestContact(
    @CurrentUser() user: AuthUser,
    @ZBody(ContactChangeRequestSchema) body: z.output<typeof ContactChangeRequestSchema>,
    @ReqContext() ctx: RequestContext,
  ) {
    return this.account.requestContactChange(user.id, body.identifier, ctx);
  }

  @Post('contact/verify')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Confirm the new email/phone with its code' })
  verifyContact(@CurrentUser() user: AuthUser, @ZBody(ContactChangeVerifySchema) body: z.output<typeof ContactChangeVerifySchema>) {
    return this.account.verifyContactChange(user.id, body.identifier, body.code);
  }

  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'deleteAccount: erases personal data and signs out everywhere' })
  async remove(@CurrentUser() user: AuthUser, @ZBody(DeleteAccountSchema) body: z.output<typeof DeleteAccountSchema>) {
    await this.account.deleteAccount(user.id, body.password);
  }

  @Post('instructor-application')
  @Roles('LEARNER')
  @ApiOperation({ summary: 'Apply to become an instructor (reviewed by an admin)' })
  apply(@CurrentUser() user: AuthUser, @ZBody(InstructorApplicationSchema) body: z.output<typeof InstructorApplicationSchema>) {
    return this.account.applyAsInstructor(user.id, body);
  }

  // ------------------------------------------------------- manageDevices

  @Get('devices')
  @ApiOperation({ summary: 'List signed-in devices (max 2)' })
  listDevices(@CurrentUser() user: AuthUser) {
    return this.devices.list(user.id, user.deviceId);
  }

  @Patch('devices/current')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Update this device (FCM push token, app version)' })
  async updateCurrentDevice(@CurrentUser() user: AuthUser, @ZBody(UpdateCurrentDeviceSchema) body: z.output<typeof UpdateCurrentDeviceSchema>) {
    await this.devices.updateCurrent(user.deviceId, body);
  }

  @Delete('devices/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Sign out one of your devices' })
  async revokeDevice(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    await this.devices.revokeOwnDevice(user.id, id);
  }
}
