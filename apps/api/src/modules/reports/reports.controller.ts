import { Controller, Get, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CreateReportSchema } from '@edu/shared';
import type { z } from 'zod';
import { Authenticated, AuthUser, CurrentUser } from '../../common/decorators/auth';
import { ZBody } from '../../common/decorators/zod';
import { ReportsService } from './reports.service';

@ApiTags('reports')
@Controller()
@Authenticated()
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Post('reports')
  @Throttle({ default: { limit: 20, ttl: 3_600_000 } })
  @ApiOperation({ summary: 'Report a lesson, course, review, Q&A post, chat message or user to the admin team' })
  create(@CurrentUser() u: AuthUser, @ZBody(CreateReportSchema) b: z.output<typeof CreateReportSchema>) {
    return this.reports.create(u, b);
  }

  @Get('me/reports')
  @ApiOperation({ summary: 'Reports I filed and their outcome' })
  mine(@CurrentUser() u: AuthUser) {
    return this.reports.mine(u.id);
  }
}
