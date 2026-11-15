import { Controller, Get, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { MessagesQuerySchema, SendMessageSchema, StartChatSchema } from '@edu/shared';
import type { z } from 'zod';
import { Authenticated, AuthUser, CurrentUser } from '../../common/decorators/auth';
import { ZBody, ZQuery } from '../../common/decorators/zod';
import { ChatService } from './chat.service';

@ApiTags('chat')
@Controller('chats')
@Authenticated()
export class ChatController {
  constructor(private readonly chat: ChatService) {}

  @Get()
  @ApiOperation({ summary: 'My conversations, newest first, with unread counts' })
  list(@CurrentUser() u: AuthUser) {
    return this.chat.list(u);
  }

  @Get('unread')
  async unread(@CurrentUser() u: AuthUser) {
    return { unread: await this.chat.unreadCount(u.id) };
  }

  @Post()
  @ApiOperation({ summary: 'Open (or reuse) a chat. Learner → instructorId; instructor → learnerId. Requires a paid enrollment.' })
  start(@CurrentUser() u: AuthUser, @ZBody(StartChatSchema) b: z.output<typeof StartChatSchema>) {
    return this.chat.start(u, b);
  }

  @Get(':id/messages')
  @ApiOperation({ summary: 'Messages (poll with ?after=<ISO time> for new ones); marks incoming as read' })
  messages(@CurrentUser() u: AuthUser, @Param('id') id: string, @ZQuery(MessagesQuerySchema) q: z.output<typeof MessagesQuerySchema>) {
    return this.chat.messages(u, id, q.after);
  }

  @Post(':id/messages')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  send(@CurrentUser() u: AuthUser, @Param('id') id: string, @ZBody(SendMessageSchema) b: z.output<typeof SendMessageSchema>) {
    return this.chat.send(u, id, b.body);
  }
}
