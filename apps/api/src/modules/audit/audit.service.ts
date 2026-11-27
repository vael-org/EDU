import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService, type Tx } from '../../infra/prisma/prisma.service';

export interface AuditEntry {
  /** null for actions the system takes on its own (e.g. the 4-week application cleanup). */
  actorId: string | null;
  action: string; // "user.ban", "instructor.approve", …
  targetType: string;
  targetId?: string;
  metadata?: Prisma.InputJsonValue;
  ip?: string | null;
}

/** Append-only record of admin actions. Pass the transaction so the log commits with the change. */
@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async log(entry: AuditEntry, tx: Tx = this.prisma) {
    await tx.auditLog.create({ data: { ...entry, ip: entry.ip ?? null } });
  }
}
