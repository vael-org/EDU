import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { APPLICATION_RETENTION_DAYS } from '@edu/shared';
import { ENV, type Env } from '../../config/env';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ApplicationsService } from './applications.service';

const EVERY = 6 * 3_600_000;

/**
 * Privacy promise in the application form: an application that isn't approved is deleted after 4 weeks,
 * files included. Rejected ones count from the decision; drafts and "sent back" ones from the lecturer's
 * last change. Applications waiting for review and approved portfolios are never touched.
 * Runs at start-up and every 6 hours (idempotent, so several API instances are harmless).
 */
@Injectable()
export class ApplicationsCleanupService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ApplicationsCleanupService.name);
  private timer?: NodeJS.Timeout;

  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly prisma: PrismaService,
    private readonly applications: ApplicationsService,
    private readonly audit: AuditService,
  ) {}

  onModuleInit() {
    if (this.env.NODE_ENV === 'test') return;
    const tick = () => this.run().catch((e) => this.logger.error(`Application cleanup failed: ${(e as Error).message}`));
    void tick();
    this.timer = setInterval(tick, EVERY);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  /** Returns how many applications were deleted. */
  async run(now = new Date()): Promise<number> {
    const cutoff = new Date(now.getTime() - APPLICATION_RETENTION_DAYS * 86_400_000);
    const expired = await this.prisma.instructorProfile.findMany({
      where: {
        OR: [
          { status: 'REJECTED', reviewedAt: { lt: cutoff } },
          { status: { in: ['DRAFT', 'CHANGES_REQUESTED'] }, updatedAt: { lt: cutoff } },
        ],
      },
      select: { id: true, userId: true, status: true },
    });
    for (const p of expired) {
      const files = await this.prisma.instructorFile.findMany({ where: { userId: p.userId } });
      for (const f of files) await this.applications.removeFile(f);
      // deleteMany: a concurrent run may have removed it already.
      await this.prisma.instructorProfile.deleteMany({ where: { id: p.id } });
      await this.audit.log({ actorId: null, action: 'instructor.application_deleted', targetType: 'user', targetId: p.userId, metadata: { status: p.status, files: files.length } });
    }
    if (expired.length) this.logger.log(`Deleted ${expired.length} expired instructor application(s)`);
    return expired.length;
  }
}
