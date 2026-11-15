import { HttpStatus, Injectable } from '@nestjs/common';
import { CreateReportSchema, ErrorCode, MyReportDto } from '@edu/shared';
import type { z } from 'zod';
import { AppException } from '../../common/app-exception';
import type { AuthUser } from '../../common/decorators/auth';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { LearningService } from '../learning/learning.service';
import { resolveTarget } from './report-targets';

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly learning: LearningService,
  ) {}

  async create(user: AuthUser, input: z.output<typeof CreateReportSchema>) {
    const target = await resolveTarget(this.prisma, this.learning, user, input.targetType, input.targetId);
    if (target.reportedUserId === user.id) {
      throw new AppException(ErrorCode.BAD_REQUEST, HttpStatus.BAD_REQUEST, 'You cannot report your own content');
    }
    const open = await this.prisma.report.findFirst({
      where: { reporterId: user.id, targetType: input.targetType, targetId: input.targetId, status: 'OPEN' },
    });
    if (open) throw new AppException(ErrorCode.ALREADY_REPORTED, HttpStatus.CONFLICT, 'You already reported this; our team is reviewing it');

    const report = await this.prisma.report.create({
      data: {
        reporterId: user.id,
        targetType: input.targetType,
        targetId: input.targetId,
        reason: input.reason,
        details: input.details ?? null,
        reportedUserId: target.reportedUserId,
        courseId: target.courseId,
      },
    });
    return { id: report.id, status: report.status };
  }

  async mine(userId: string): Promise<MyReportDto[]> {
    const rows = await this.prisma.report.findMany({ where: { reporterId: userId }, orderBy: { createdAt: 'desc' }, take: 50 });
    return Promise.all(
      rows.map(async (r) => ({
        id: r.id,
        targetType: r.targetType,
        reason: r.reason as MyReportDto['reason'],
        status: r.status,
        resolution: r.resolution,
        createdAt: r.createdAt.toISOString(),
        summary: await this.summary(r.targetType, r.targetId),
      })),
    );
  }

  /** Short description that survives the target being hidden or deleted. */
  async summary(type: string, id: string): Promise<string> {
    switch (type) {
      case 'LESSON':
        return (await this.prisma.lesson.findUnique({ where: { id }, select: { title: true } }))?.title ?? 'Lesson';
      case 'COURSE':
        return (await this.prisma.course.findUnique({ where: { id }, select: { title: true } }))?.title ?? 'Course';
      case 'USER':
        return (await this.prisma.user.findUnique({ where: { id }, select: { name: true } }))?.name ?? 'User';
      case 'MESSAGE':
        return 'Chat message';
      case 'REVIEW':
        return 'Course review';
      default:
        return 'Q&A post';
    }
  }
}
