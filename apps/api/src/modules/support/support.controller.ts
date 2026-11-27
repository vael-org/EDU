import { Controller, Get, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AdminSupportQuerySchema, CreateSupportTicketSchema, ResolveSupportSchema, SupportMessageSchema } from '@edu/shared';
import type { z } from 'zod';
import { AuthUser, CurrentUser, ReqContext, RequestContext, Roles } from '../../common/decorators/auth';
import { ZBody, ZQuery } from '../../common/decorators/zod';
import { SupportService } from './support.service';

/** Approved lecturers write to the EDU team (support requests, complaints, portfolio change requests). */
@ApiTags('support')
@Controller('support')
@Roles('INSTRUCTOR')
export class SupportController {
  constructor(private readonly svc: SupportService) {}

  @Get()
  mine(@CurrentUser() u: AuthUser) {
    return this.svc.mine(u.id);
  }

  @Post()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Open a support request (a complaint is the COMPLAINT category)' })
  create(@CurrentUser() u: AuthUser, @ZBody(CreateSupportTicketSchema) b: z.output<typeof CreateSupportTicketSchema>) {
    return this.svc.create(u, b);
  }

  @Get(':id')
  thread(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.svc.thread(u.id, id);
  }

  @Post(':id/messages')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  reply(@CurrentUser() u: AuthUser, @Param('id') id: string, @ZBody(SupportMessageSchema) b: z.output<typeof SupportMessageSchema>) {
    return this.svc.reply(u, id, b.body);
  }
}

@ApiTags('admin: support')
@Controller('admin/support')
@Roles('ADMIN')
export class AdminSupportController {
  constructor(private readonly svc: SupportService) {}

  @Get()
  queue(@ZQuery(AdminSupportQuerySchema) q: z.output<typeof AdminSupportQuerySchema>) {
    return this.svc.queue(q);
  }

  @Get(':id')
  thread(@Param('id') id: string) {
    return this.svc.teamThread(id);
  }

  @Post(':id/messages')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  reply(@CurrentUser() a: AuthUser, @Param('id') id: string, @ZBody(SupportMessageSchema) b: z.output<typeof SupportMessageSchema>, @ReqContext() ctx: RequestContext) {
    return this.svc.teamReply(a, id, b.body, ctx);
  }

  @Post(':id/resolve')
  @HttpCode(HttpStatus.OK)
  resolve(@CurrentUser() a: AuthUser, @Param('id') id: string, @ZBody(ResolveSupportSchema) b: z.output<typeof ResolveSupportSchema>, @ReqContext() ctx: RequestContext) {
    return this.svc.resolve(a, id, b.note, ctx);
  }
}
