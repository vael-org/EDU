import { Controller, Get, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ChangeRoleSchema, ListUsersQuerySchema, ReasonSchema, SuspendUserSchema } from '@edu/shared';
import type { z } from 'zod';
import { AuthUser, CurrentUser, ReqContext, RequestContext, Roles } from '../../common/decorators/auth';
import { ZBody, ZQuery } from '../../common/decorators/zod';
import { AdminUsersService } from './admin-users.service';

@ApiTags('admin: users')
@Controller('admin/users')
@Roles('ADMIN')
export class AdminUsersController {
  constructor(private readonly users: AdminUsersService) {}

  @Get()
  @ApiOperation({ summary: 'listUsers (search by email/phone/name, filter by role/status)' })
  list(@ZQuery(ListUsersQuerySchema) q: z.output<typeof ListUsersQuerySchema>) {
    return this.users.list(q);
  }

  @Get(':id')
  @ApiOperation({ summary: 'getUserDetail' })
  detail(@Param('id') id: string) {
    return this.users.detail(id);
  }

  @Post(':id/ban')
  @HttpCode(HttpStatus.OK)
  ban(@CurrentUser() a: AuthUser, @Param('id') id: string, @ZBody(ReasonSchema) b: z.output<typeof ReasonSchema>, @ReqContext() ctx: RequestContext) {
    return this.users.ban(a, id, b.reason, ctx);
  }

  @Post(':id/suspend')
  @HttpCode(HttpStatus.OK)
  suspend(@CurrentUser() a: AuthUser, @Param('id') id: string, @ZBody(SuspendUserSchema) b: z.output<typeof SuspendUserSchema>, @ReqContext() ctx: RequestContext) {
    return this.users.suspend(a, id, b.until, b.reason, ctx);
  }

  @Post(':id/restore')
  @HttpCode(HttpStatus.OK)
  restore(@CurrentUser() a: AuthUser, @Param('id') id: string, @ReqContext() ctx: RequestContext) {
    return this.users.restore(a, id, ctx);
  }

  @Post(':id/role')
  @HttpCode(HttpStatus.OK)
  changeRole(@CurrentUser() a: AuthUser, @Param('id') id: string, @ZBody(ChangeRoleSchema) b: z.output<typeof ChangeRoleSchema>, @ReqContext() ctx: RequestContext) {
    return this.users.changeRole(a, id, b.role, ctx);
  }

  @Post(':id/reset-password')
  @HttpCode(HttpStatus.OK)
  resetPassword(@CurrentUser() a: AuthUser, @Param('id') id: string, @ReqContext() ctx: RequestContext) {
    return this.users.resetPassword(a, id, ctx);
  }

  @Post(':id/instructor/approve')
  @HttpCode(HttpStatus.OK)
  approve(@CurrentUser() a: AuthUser, @Param('id') id: string, @ReqContext() ctx: RequestContext) {
    return this.users.approveInstructor(a, id, ctx);
  }

  @Post(':id/instructor/reject')
  @HttpCode(HttpStatus.OK)
  reject(@CurrentUser() a: AuthUser, @Param('id') id: string, @ZBody(ReasonSchema) b: z.output<typeof ReasonSchema>, @ReqContext() ctx: RequestContext) {
    return this.users.rejectInstructor(a, id, b.reason, ctx);
  }
}
