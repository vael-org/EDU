import { HttpStatus, Injectable } from '@nestjs/common';
import type { Prisma, SupportCategory, SupportStatus } from '@prisma/client';
import { ErrorCode, SUPPORT_TEAM_NAME, SupportMessageDto, SupportThreadDto, SupportTicketDto } from '@edu/shared';
import { AppException } from '../../common/app-exception';
import type { AuthUser, RequestContext } from '../../common/decorators/auth';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { LecturerMail } from '../applications/lecturer-mail.service';
import { InAppNotifications } from '../notifications/notifications.service';

const ticketInclude = {
  course: { select: { id: true, title: true } },
  instructor: { select: { id: true, name: true, email: true } },
} satisfies Prisma.SupportTicketInclude;
type TicketRow = Prisma.SupportTicketGetPayload<{ include: typeof ticketInclude }>;

/**
 * Lecturer ↔ EDU team conversations. Status follows who wrote last: OPEN waits for the team, ANSWERED for the
 * lecturer; only the team resolves, and a new lecturer message reopens it. Team replies show as "EDU Support".
 */
@Injectable()
export class SupportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: InAppNotifications,
    private readonly mail: LecturerMail,
  ) {}

  // ------------------------------------------------------------- lecturer

  async create(user: AuthUser, input: { category: SupportCategory; subject: string; body: string; courseId?: string; field?: string }) {
    if (input.courseId) {
      const course = await this.prisma.course.findFirst({ where: { id: input.courseId, instructorId: user.id, deletedAt: null }, select: { id: true } });
      if (!course) throw new AppException(ErrorCode.BAD_REQUEST, HttpStatus.BAD_REQUEST, 'Choose one of your own courses');
    }
    const ticket = await this.prisma.supportTicket.create({
      data: {
        instructorId: user.id,
        category: input.category,
        subject: input.subject,
        field: input.field ?? null,
        courseId: input.courseId ?? null,
        messages: { create: { senderId: user.id, fromTeam: false, body: input.body } },
      },
      include: ticketInclude,
    });
    return this.toDto(ticket, 0, false);
  }

  async mine(userId: string): Promise<SupportTicketDto[]> {
    const rows = await this.prisma.supportTicket.findMany({ where: { instructorId: userId }, include: ticketInclude, orderBy: { lastMessageAt: 'desc' }, take: 100 });
    const unread = await this.unreadBy(rows.map((r) => r.id), true);
    return rows.map((r) => this.toDto(r, unread.get(r.id) ?? 0, false));
  }

  async thread(userId: string, id: string): Promise<SupportThreadDto> {
    const ticket = await this.own(userId, id);
    return this.readThread(ticket, false);
  }

  async reply(user: AuthUser, id: string, body: string): Promise<SupportThreadDto> {
    const ticket = await this.own(user.id, id);
    await this.prisma.$transaction([
      this.prisma.supportMessage.create({ data: { ticketId: id, senderId: user.id, fromTeam: false, body } }),
      // Writing again reopens a resolved request.
      this.prisma.supportTicket.update({ where: { id }, data: { status: 'OPEN', lastMessageAt: new Date(), resolvedAt: null, resolvedById: null, resolutionNote: null } }),
    ]);
    return this.readThread({ ...ticket }, false);
  }

  // ---------------------------------------------------------------- team

  async queue(q: { status: SupportStatus; category?: SupportCategory }): Promise<SupportTicketDto[]> {
    const rows = await this.prisma.supportTicket.findMany({
      where: { status: q.status, ...(q.category && { category: q.category }) },
      include: ticketInclude,
      orderBy: { lastMessageAt: q.status === 'OPEN' ? 'asc' : 'desc' },
      take: 200,
    });
    const unread = await this.unreadBy(rows.map((r) => r.id), false);
    return rows.map((r) => this.toDto(r, unread.get(r.id) ?? 0, true));
  }

  async teamThread(id: string): Promise<SupportThreadDto> {
    return this.readThread(await this.any(id), true);
  }

  async teamReply(admin: AuthUser, id: string, body: string, ctx: RequestContext): Promise<SupportThreadDto> {
    const ticket = await this.any(id);
    await this.prisma.$transaction(async (tx) => {
      const m = await tx.supportMessage.create({ data: { ticketId: id, senderId: admin.id, fromTeam: true, body } });
      // Replies show as "EDU Support"; the log keeps which admin wrote it.
      await this.audit.log({ actorId: admin.id, action: 'support.reply', targetType: 'support_ticket', targetId: id, metadata: { messageId: m.id }, ip: ctx.ip }, tx);
      await tx.supportTicket.update({ where: { id }, data: { status: 'ANSWERED', lastMessageAt: new Date(), resolvedAt: null, resolvedById: null, resolutionNote: null } });
      await this.notifications.notify(ticket.instructorId, 'SUPPORT', `${SUPPORT_TEAM_NAME} replied`, `${ticket.subject}: ${body.slice(0, 120)}`, { ticketId: id }, tx);
    });
    await this.mail.send(ticket.instructorId, `${SUPPORT_TEAM_NAME} replied: ${ticket.subject}`, [`${SUPPORT_TEAM_NAME} replied to your request "${ticket.subject}":`, body], { label: 'Open the conversation', path: `/studio/support/${id}` });
    return this.readThread(ticket, true);
  }

  async resolve(admin: AuthUser, id: string, note: string, ctx: RequestContext): Promise<SupportTicketDto> {
    const ticket = await this.any(id);
    const updated = await this.prisma.$transaction(async (tx) => {
      const t = await tx.supportTicket.update({
        where: { id },
        data: { status: 'RESOLVED', resolvedAt: new Date(), resolvedById: admin.id, resolutionNote: note },
        include: ticketInclude,
      });
      await this.audit.log({ actorId: admin.id, action: 'support.resolve', targetType: 'support_ticket', targetId: id, metadata: { note, category: ticket.category }, ip: ctx.ip }, tx);
      await this.notifications.notify(ticket.instructorId, 'SUPPORT', 'Your request is resolved', `${ticket.subject}: ${note.slice(0, 120)}`, { ticketId: id }, tx);
      return t;
    });
    await this.mail.send(ticket.instructorId, `Resolved: ${ticket.subject}`, [`${SUPPORT_TEAM_NAME} marked your request "${ticket.subject}" as resolved:`, note, 'Not solved? Write again in the conversation and it opens again.'], { label: 'Open the conversation', path: `/studio/support/${id}` });
    return this.toDto(updated, 0, true);
  }

  // -------------------------------------------------------------- helpers

  /** 404 (not 403) for someone else's request, so ids don't reveal anything. */
  private async own(userId: string, id: string) {
    const t = await this.prisma.supportTicket.findFirst({ where: { id, instructorId: userId }, include: ticketInclude });
    if (!t) throw AppException.notFound('Request');
    return t;
  }

  private async any(id: string) {
    const t = await this.prisma.supportTicket.findUnique({ where: { id }, include: ticketInclude });
    if (!t) throw AppException.notFound('Request');
    return t;
  }

  /** Returns the thread and marks the other side's messages as read. */
  private async readThread(ticket: TicketRow, asTeam: boolean): Promise<SupportThreadDto> {
    await this.prisma.supportMessage.updateMany({ where: { ticketId: ticket.id, fromTeam: !asTeam, readAt: null }, data: { readAt: new Date() } });
    const [fresh, messages] = await Promise.all([
      this.prisma.supportTicket.findUniqueOrThrow({ where: { id: ticket.id }, include: ticketInclude }),
      this.prisma.supportMessage.findMany({ where: { ticketId: ticket.id }, orderBy: { createdAt: 'asc' }, take: 500 }),
    ]);
    return {
      ticket: this.toDto(fresh, 0, asTeam),
      messages: messages.map(
        (m): SupportMessageDto => ({ id: m.id, body: m.body, createdAt: m.createdAt.toISOString(), fromTeam: m.fromTeam, senderName: m.fromTeam ? SUPPORT_TEAM_NAME : fresh.instructor.name }),
      ),
    };
  }

  /** Unread per ticket: team messages for the lecturer (forLecturer), lecturer messages for the team. */
  private async unreadBy(ids: string[], forLecturer: boolean) {
    if (!ids.length) return new Map<string, number>();
    const rows = await this.prisma.supportMessage.groupBy({ by: ['ticketId'], where: { ticketId: { in: ids }, fromTeam: forLecturer, readAt: null }, _count: true });
    return new Map(rows.map((r) => [r.ticketId, r._count]));
  }

  private toDto(t: TicketRow, unread: number, forTeam: boolean): SupportTicketDto {
    return {
      id: t.id,
      category: t.category,
      subject: t.subject,
      status: t.status,
      field: t.field,
      course: t.course,
      createdAt: t.createdAt.toISOString(),
      lastMessageAt: t.lastMessageAt.toISOString(),
      resolvedAt: t.resolvedAt?.toISOString() ?? null,
      resolutionNote: t.resolutionNote,
      unread,
      ...(forTeam && { instructor: t.instructor }),
    };
  }
}
