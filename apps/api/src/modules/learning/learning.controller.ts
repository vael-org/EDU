import { Controller, Delete, Get, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { SaveProgressSchema, SubmitQuizSchema } from '@edu/shared';
import type { z } from 'zod';
import { Authenticated, AuthUser, CurrentUser, Public } from '../../common/decorators/auth';
import { ZBody } from '../../common/decorators/zod';
import { LearningService } from './learning.service';

@ApiTags('learning')
@Controller()
export class LearningController {
  constructor(private readonly learning: LearningService) {}

  @Get('me/courses')
  @Authenticated()
  @ApiOperation({ summary: 'getMyCourses with progress' })
  myCourses(@CurrentUser() u: AuthUser) {
    return this.learning.myCourses(u.id);
  }

  @Get('learn/:slug')
  @Public()
  @ApiOperation({ summary: 'Course player curriculum with completion state' })
  curriculum(@Param('slug') slug: string, @CurrentUser() u?: AuthUser) {
    return this.learning.curriculum(u, slug);
  }

  @Get('lessons/:id')
  @Public()
  @ApiOperation({ summary: 'Lesson content (stream URL, subtitles, quiz without answers). Preview lessons are public.' })
  lesson(@Param('id') id: string, @CurrentUser() u?: AuthUser) {
    return this.learning.lesson(u, id);
  }

  @Post('lessons/:id/progress')
  @Authenticated()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'saveWatchPosition (auto-completes at 90% watched)' })
  progress(@CurrentUser() u: AuthUser, @Param('id') id: string, @ZBody(SaveProgressSchema) b: z.output<typeof SaveProgressSchema>) {
    return this.learning.saveProgress(u, id, b.positionSec, b.durationSec);
  }

  @Post('lessons/:id/complete')
  @Authenticated()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'markLessonComplete' })
  complete(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.learning.complete(u, id);
  }

  @Delete('lessons/:id/complete')
  @Authenticated()
  @ApiOperation({ summary: 'unmarkLessonComplete (not for quizzes; an issued certificate stays valid)' })
  uncomplete(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.learning.uncomplete(u, id);
  }

  @Post('quizzes/:id/attempts')
  @Authenticated()
  @ApiOperation({ summary: 'submitQuiz → auto-graded result' })
  submit(@CurrentUser() u: AuthUser, @Param('id') id: string, @ZBody(SubmitQuizSchema) b: z.output<typeof SubmitQuizSchema>) {
    return this.learning.submitQuiz(u, id, b.answers);
  }

  @Get('me/certificates')
  @Authenticated()
  certificates(@CurrentUser() u: AuthUser) {
    return this.learning.myCertificates(u.id);
  }

  @Get('certificates/:serial')
  @Public()
  @ApiOperation({ summary: 'Public certificate verification' })
  certificate(@Param('serial') serial: string) {
    return this.learning.certificate(serial);
  }
}
