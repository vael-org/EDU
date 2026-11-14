import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AppVersionCheck, AppVersionQuerySchema } from '@edu/shared';
import type { z } from 'zod';
import { AppException } from '../../common/app-exception';
import { Public } from '../../common/decorators/auth';
import { ZQuery } from '../../common/decorators/zod';
import { compareVersions } from '../../common/utils/semver';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { RedisService } from '../../infra/redis/redis.service';

@ApiTags('system')
@Controller()
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  @Get('health')
  @Public()
  async health() {
    await this.prisma.$queryRaw`SELECT 1`;
    await this.redis.ping();
    return { status: 'ok' };
  }

  @Get('app-version')
  @Public()
  @ApiOperation({ summary: 'Forced app-update check for the mobile app' })
  async appVersion(@ZQuery(AppVersionQuerySchema) q: z.output<typeof AppVersionQuerySchema>): Promise<AppVersionCheck> {
    const policy = await this.prisma.appVersionPolicy.findUnique({ where: { platform: q.platform } });
    if (!policy) throw AppException.notFound('Version policy');
    return {
      updateRequired: compareVersions(q.version, policy.minVersion) < 0,
      updateAvailable: compareVersions(q.version, policy.latestVersion) < 0,
      latestVersion: policy.latestVersion,
      storeUrl: policy.storeUrl,
    };
  }
}
