import { Controller, Get, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Authenticated, AuthUser, CurrentUser } from '../../common/decorators/auth';
import { InAppNotifications } from './notifications.service';

@ApiTags('me')
@Controller('me/notifications')
@Authenticated()
export class NotificationsController {
  constructor(private readonly notifications: InAppNotifications) {}

  @Get()
  list(@CurrentUser() u: AuthUser) {
    return this.notifications.list(u.id);
  }

  @Post('read-all')
  @HttpCode(HttpStatus.NO_CONTENT)
  async readAll(@CurrentUser() u: AuthUser) {
    await this.notifications.markAllRead(u.id);
  }
}
