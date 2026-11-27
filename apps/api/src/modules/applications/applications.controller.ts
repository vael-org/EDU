import { Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Put, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  ApplicationDraftSchema,
  ApplicationFileKindSchema,
  ApproveApplicationSchema,
  FILE_LIMITS,
  InstructorStatusSchema,
  PortfolioEditSchema,
  ReasonSchema,
  RequestChangesSchema,
} from '@edu/shared';
import { z } from 'zod';
import { Authenticated, AuthUser, CurrentUser, Public, ReqContext, RequestContext, Roles } from '../../common/decorators/auth';
import { ZBody, ZQuery } from '../../common/decorators/zod';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { ApplicationsService } from './applications.service';

/** Files are held in memory while checked: the video has its own route so only it may reach 100 MB. */
const MAX_DOCUMENT = Math.max(...Object.entries(FILE_LIMITS).filter(([k]) => k !== 'SAMPLE_VIDEO').map(([, l]) => l.maxBytes));
const KindParam = new ZodValidationPipe(ApplicationFileKindSchema.exclude(['SAMPLE_VIDEO']));
const ListQuery = z.object({ status: InstructorStatusSchema.default('PENDING') });

/** The lecturer's own application ("Teach on EDU"). Writing is for learners; reading also after approval. */
@ApiTags('instructor application')
@Controller('me/instructor-application')
@Authenticated()
export class MyApplicationController {
  constructor(private readonly svc: ApplicationsService) {}

  @Get()
  @ApiOperation({ summary: 'My application: fields, files, status, comments, what is still missing' })
  mine(@CurrentUser() u: AuthUser) {
    return this.svc.mine(u.id);
  }

  @Put()
  @Roles('LEARNER')
  @ApiOperation({ summary: 'Save the draft (merges with earlier fields)' })
  save(@CurrentUser() u: AuthUser, @ZBody(ApplicationDraftSchema) body: z.output<typeof ApplicationDraftSchema>) {
    return this.svc.saveDraft(u.id, body);
  }

  @Post('submit')
  @Roles('LEARNER')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Submit for review (all required parts, at most 3 a day)' })
  submit(@CurrentUser() u: AuthUser, @ReqContext() ctx: RequestContext) {
    return this.svc.submit(u, ctx);
  }

  @Post('files/SAMPLE_VIDEO')
  @Roles('LEARNER')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: FILE_LIMITS.SAMPLE_VIDEO.maxBytes, files: 1 } }))
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', properties: { file: { type: 'string', format: 'binary' } } } })
  @ApiOperation({ summary: 'Upload the sample lesson video (MP4, WebM or MOV, max 100 MB)' })
  uploadVideo(@CurrentUser() u: AuthUser, @UploadedFile() file?: Express.Multer.File) {
    return this.svc.uploadFile(u.id, 'SAMPLE_VIDEO', file);
  }

  @Post('files/:kind')
  @Roles('LEARNER')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_DOCUMENT, files: 1 } }))
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', properties: { file: { type: 'string', format: 'binary' } } } })
  @ApiOperation({ summary: 'Upload a photo, CV, certificate or portfolio file (max 20 MB)' })
  upload(@CurrentUser() u: AuthUser, @Param('kind', KindParam) kind: Exclude<z.output<typeof ApplicationFileKindSchema>, 'SAMPLE_VIDEO'>, @UploadedFile() file?: Express.Multer.File) {
    return this.svc.uploadFile(u.id, kind, file);
  }

  @Get('files/:id')
  @ApiOperation({ summary: 'Download one of my private files' })
  file(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.svc.ownFile(u.id, id);
  }

  @Delete('files/:id')
  @Roles('LEARNER')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    await this.svc.deleteFile(u.id, id);
  }
}

@ApiTags('admin: instructor applications')
@Controller('admin/applications')
@Roles('ADMIN')
export class AdminApplicationsController {
  constructor(private readonly svc: ApplicationsService) {}

  @Get()
  list(@ZQuery(ListQuery) q: z.output<typeof ListQuery>) {
    return this.svc.list(q.status);
  }

  @Get(':userId')
  detail(@Param('userId') userId: string) {
    return this.svc.detail(userId);
  }

  @Get(':userId/files/:id')
  file(@CurrentUser() a: AuthUser, @Param('userId') userId: string, @Param('id') id: string, @ReqContext() ctx: RequestContext) {
    return this.svc.adminFile(a, userId, id, ctx);
  }

  @Post(':userId/approve')
  @HttpCode(HttpStatus.OK)
  async approve(@CurrentUser() a: AuthUser, @Param('userId') userId: string, @ZBody(ApproveApplicationSchema) b: z.output<typeof ApproveApplicationSchema>, @ReqContext() ctx: RequestContext) {
    await this.svc.approve(a, userId, b.note, ctx);
    return this.svc.detail(userId);
  }

  @Post(':userId/request-changes')
  @HttpCode(HttpStatus.OK)
  async requestChanges(@CurrentUser() a: AuthUser, @Param('userId') userId: string, @ZBody(RequestChangesSchema) b: z.output<typeof RequestChangesSchema>, @ReqContext() ctx: RequestContext) {
    await this.svc.requestChanges(a, userId, b, ctx);
    return this.svc.detail(userId);
  }

  @Post(':userId/reject')
  @HttpCode(HttpStatus.OK)
  async reject(@CurrentUser() a: AuthUser, @Param('userId') userId: string, @ZBody(ReasonSchema) b: z.output<typeof ReasonSchema>, @ReqContext() ctx: RequestContext) {
    await this.svc.reject(a, userId, b.reason, ctx);
    return this.svc.detail(userId);
  }

  @Patch(':userId/portfolio')
  async editPortfolio(@CurrentUser() a: AuthUser, @Param('userId') userId: string, @ZBody(PortfolioEditSchema) b: z.output<typeof PortfolioEditSchema>, @ReqContext() ctx: RequestContext) {
    await this.svc.editPortfolio(a, userId, b, ctx);
    return this.svc.detail(userId);
  }
}

@ApiTags('instructors')
@Controller('instructors')
export class InstructorsPublicController {
  constructor(private readonly svc: ApplicationsService) {}

  @Get(':slug')
  @Public()
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOperation({ summary: 'Public instructor portfolio' })
  portfolio(@Param('slug') slug: string) {
    return this.svc.publicPortfolio(slug);
  }
}
