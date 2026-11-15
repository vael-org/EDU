import { HttpStatus, Injectable } from '@nestjs/common';
import type { Conversation } from '@prisma/client';
import { ConversationDto, ErrorCode, MessageDto } from '@edu/shared';
import { AppException } from '../../common/app-exception';
import type { AuthUser } from '../../common/decorators/auth';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { CoursePresenter } from '../catalog/course.presenter';
import { InAppNotifications } from '../notifications/notifications.service';

const person = { select: { id: true, name: true, avatarKey: true, role: true, status: true } };
const HIDDEN_TEXT = 'This message was removed by EDU moderators.';

/**
 * Private learner ↔ instructor messaging. A thread exists only while the learner has
 * PAID for at least one of the instructor's courses (free enrollments don't unlock it).
 */
@Injectable()
export class ChatService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly presenter: CoursePresenter,
    private readonly notifications: InAppNotifications,
  ) {}

  /** The paid courses connecting a learner to an instructor; empty = not allowed to chat. */
  async paidCourses(learnerId: string, instructorId: string) {
    const rows = await this.prisma.enrollment.findMany({
      where: { userId: learnerId, status: 'ACTIVE', source: 'PURCHASE', course: { instructorId } },
      select: { course: { select: { slug: true, title: true } } },
    });
    return rows.map((r) => r.course);
  }

  async start(user: AuthUser, input: { instructorId?: string; learnerId?: string }): Promise<ConversationDto> {
    const asLearner = !!input.instructorId;
    if (!asLearner && user.role === 'LEARNER') throw this.notAllowed('Only instructors can start a chat with a learner');
    const learnerId = asLearner ? user.id : input.learnerId!;
    const instructorId = asLearner ? input.instructorId! : user.id;
    if (learnerId === instructorId) throw this.notAllowed('You cannot message yourself');
    if ((await this.paidCourses(learnerId, instructorId)).length === 0) {
      throw this.notAllowed(asLearner ? 'Buy one of this instructor’s courses to message them' : 'This learner has not bought any of your courses');
    }
    const convo = await this.prisma.conversation.upsert({
      where: { learnerId_instructorId: { learnerId, instructorId } },
      update: {},
      create: { learnerId, instructorId },
    });
    return this.toDto(user.id, convo);
  }

  async list(user: AuthUser): Promise<ConversationDto[]> {
    const rows = await this.prisma.conversation.findMany({
      where: { OR: [{ learnerId: user.id }, { instructorId: user.id }] },
      orderBy: { lastMessageAt: 'desc' },
    });
    return Promise.all(rows.map((c) => this.toDto(user.id, c)));
  }

  async unreadCount(userId: string) {
    return this.prisma.message.count({
      where: { senderId: { not: userId }, readAt: null, conversation: { OR: [{ learnerId: userId }, { instructorId: userId }] } },
    });
  }

  /** Messages after `after` (or the latest 100); marks the other person's messages as read. */
  async messages(user: AuthUser, id: string, after?: string): Promise<MessageDto[]> {
    await this.participant(user.id, id);
    const rows = await this.prisma.message.findMany({
      where: { conversationId: id, ...(after && { createdAt: { gt: new Date(after) } }) },
      orderBy: { createdAt: after ? 'asc' : 'desc' },
      take: 100,
    });
    const list = after ? rows : rows.reverse();
    const unread = list.filter((m) => m.senderId !== user.id && !m.readAt).map((m) => m.id);
    if (unread.length) await this.prisma.message.updateMany({ where: { id: { in: unread } }, data: { readAt: new Date() } });
    return list.map((m) => ({
      id: m.id,
      body: m.hiddenAt ? HIDDEN_TEXT : m.body,
      fromMe: m.senderId === user.id,
      hidden: !!m.hiddenAt,
      readAt: m.readAt?.toISOString() ?? (unread.includes(m.id) ? new Date().toISOString() : null),
      createdAt: m.createdAt.toISOString(),
    }));
  }

  async send(user: AuthUser, id: string, body: string): Promise<MessageDto> {
    const convo = await this.participant(user.id, id);
    const otherId = convo.learnerId === user.id ? convo.instructorId : convo.learnerId;
    const other = await this.prisma.user.findUniqueOrThrow({ where: { id: otherId }, select: { name: true, status: true } });
    if (other.status !== 'ACTIVE') throw this.notAllowed('This person can no longer receive messages');
    if ((await this.paidCourses(convo.learnerId, convo.instructorId)).length === 0) throw this.notAllowed('The course purchase that opened this chat is no longer active');

    // Notify once per burst: only when the receiver has nothing unread from this sender yet.
    const pending = await this.prisma.message.count({ where: { conversationId: id, senderId: user.id, readAt: null } });
    const [message] = await this.prisma.$transaction([
      this.prisma.message.create({ data: { conversationId: id, senderId: user.id, body } }),
      this.prisma.conversation.update({ where: { id }, data: { lastMessageAt: new Date() } }),
    ]);
    if (pending === 0) {
      const me = await this.prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { name: true } });
      await this.notifications.notify(otherId, 'CHAT_MESSAGE', `New message from ${me.name}`, body.slice(0, 120), { conversationId: id });
    }
    return { id: message.id, body: message.body, fromMe: true, hidden: false, readAt: null, createdAt: message.createdAt.toISOString() };
  }

  private async participant(userId: string, id: string): Promise<Conversation> {
    const c = await this.prisma.conversation.findUnique({ where: { id } });
    if (!c || (c.learnerId !== userId && c.instructorId !== userId)) throw AppException.notFound('Conversation');
    return c;
  }

  private async toDto(meId: string, c: Conversation): Promise<ConversationDto> {
    const myRole = c.learnerId === meId ? 'learner' : 'instructor';
    const otherId = myRole === 'learner' ? c.instructorId : c.learnerId;
    const [other, last, unread, courses] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({ where: { id: otherId }, ...person }),
      this.prisma.message.findFirst({ where: { conversationId: c.id }, orderBy: { createdAt: 'desc' } }),
      this.prisma.message.count({ where: { conversationId: c.id, senderId: otherId, readAt: null } }),
      this.paidCourses(c.learnerId, c.instructorId),
    ]);
    return {
      id: c.id,
      with: { ...this.presenter.person(other), role: other.role },
      myRole,
      courses,
      lastMessage: last ? { body: last.hiddenAt ? HIDDEN_TEXT : last.body, fromMe: last.senderId === meId, createdAt: last.createdAt.toISOString() } : null,
      unread,
      canSend: courses.length > 0 && other.status === 'ACTIVE',
    };
  }

  private notAllowed(message: string) {
    return new AppException(ErrorCode.CHAT_NOT_ALLOWED, HttpStatus.FORBIDDEN, message);
  }
}
