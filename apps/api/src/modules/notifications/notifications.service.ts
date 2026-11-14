import { Injectable } from '@nestjs/common';
import type { NotificationType, Prisma } from '@prisma/client';
import { NotificationDto } from '@edu/shared';
import { PrismaService, type Tx } from '../../infra/prisma/prisma.service';

/** In-app notifications. Push (FCM) delivery hooks in here in a later phase. */
@Injectable()
export class InAppNotifications {
  constructor(private readonly prisma: PrismaService) {}

  async notify(userId: string, type: NotificationType, title: string, body: string, data?: Prisma.InputJsonValue, tx: Tx = this.prisma) {
    await tx.notification.create({ data: { userId, type, title, body, data } });
  }

  async list(userId: string): Promise<{ items: NotificationDto[]; unread: number }> {
    const [items, unread] = await Promise.all([
      this.prisma.notification.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 30 }),
      this.prisma.notification.count({ where: { userId, readAt: null } }),
    ]);
    return {
      unread,
      items: items.map((n) => ({
        id: n.id,
        type: n.type,
        title: n.title,
        body: n.body,
        data: (n.data as Record<string, unknown> | null) ?? null,
        readAt: n.readAt?.toISOString() ?? null,
        createdAt: n.createdAt.toISOString(),
      })),
    };
  }

  async markAllRead(userId: string) {
    await this.prisma.notification.updateMany({ where: { userId, readAt: null }, data: { readAt: new Date() } });
  }
}
