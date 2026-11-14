import { Controller, Get, Param, Post, Put } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AnswerQuestionSchema, AskQuestionSchema, ReviewSchema } from '@edu/shared';
import type { z } from 'zod';
import { Authenticated, AuthUser, CurrentUser } from '../../common/decorators/auth';
import { ZBody } from '../../common/decorators/zod';
import { EngagementService } from './engagement.service';

@ApiTags('engagement')
@Controller()
@Authenticated()
export class EngagementController {
  constructor(private readonly engagement: EngagementService) {}

  @Put('courses/:id/review')
  @ApiOperation({ summary: 'rateCourse / writeReview (enrolled learners)' })
  review(@CurrentUser() u: AuthUser, @Param('id') id: string, @ZBody(ReviewSchema) b: z.output<typeof ReviewSchema>) {
    return this.engagement.upsertReview(u, id, b);
  }

  @Get('lessons/:id/questions')
  questions(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.engagement.questions(u, id);
  }

  @Post('lessons/:id/questions')
  @ApiOperation({ summary: 'askQuestion' })
  ask(@CurrentUser() u: AuthUser, @Param('id') id: string, @ZBody(AskQuestionSchema) b: z.output<typeof AskQuestionSchema>) {
    return this.engagement.ask(u, id, b);
  }

  @Post('questions/:id/answers')
  @ApiOperation({ summary: 'replyToQuestion (instructor replies are highlighted and resolve the question)' })
  answer(@CurrentUser() u: AuthUser, @Param('id') id: string, @ZBody(AnswerQuestionSchema) b: z.output<typeof AnswerQuestionSchema>) {
    return this.engagement.answer(u, id, b.body);
  }
}
