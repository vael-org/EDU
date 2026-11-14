import { Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Put, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  CreateCourseSchema,
  CreateLessonSchema,
  ReorderCurriculumSchema,
  SaveQuizSchema,
  SectionTitleSchema,
  UpdateCourseSchema,
  UpdateLessonSchema,
} from '@edu/shared';
import type { z } from 'zod';
import { AuthUser, CurrentUser, Roles } from '../../common/decorators/auth';
import { ZBody } from '../../common/decorators/zod';
import { InstructorService } from './instructor.service';

@ApiTags('instructor')
@Controller('instructor')
@Roles('INSTRUCTOR', 'ADMIN')
export class InstructorController {
  constructor(private readonly svc: InstructorService) {}

  @Get('stats')
  @ApiOperation({ summary: 'getEnrollmentStats + getEarnings (last 30 days and lifetime)' })
  stats(@CurrentUser() u: AuthUser) {
    return this.svc.stats(u);
  }

  @Get('courses')
  list(@CurrentUser() u: AuthUser) {
    return this.svc.list(u);
  }

  @Post('courses')
  create(@CurrentUser() u: AuthUser, @ZBody(CreateCourseSchema) b: z.output<typeof CreateCourseSchema>) {
    return this.svc.create(u, b);
  }

  @Get('courses/:id')
  editor(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.svc.editor(u, id);
  }

  @Patch('courses/:id')
  @ApiOperation({ summary: 'updateCourse incl. setPrice (USD cents / MMK)' })
  update(@CurrentUser() u: AuthUser, @Param('id') id: string, @ZBody(UpdateCourseSchema) b: z.output<typeof UpdateCourseSchema>) {
    return this.svc.update(u, id, b);
  }

  @Delete('courses/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    await this.svc.remove(u, id);
  }

  @Post('courses/:id/thumbnail')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024, files: 1 } }))
  @ApiConsumes('multipart/form-data')
  thumbnail(@CurrentUser() u: AuthUser, @Param('id') id: string, @UploadedFile() file?: Express.Multer.File) {
    return this.svc.uploadThumbnail(u, id, file);
  }

  @Post('courses/:id/submit')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'submitForReview' })
  submit(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.svc.submit(u, id);
  }

  @Get('courses/:id/students')
  @ApiOperation({ summary: 'getStudentProgressList' })
  students(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.svc.students(u, id);
  }

  @Post('courses/:id/sections')
  addSection(@CurrentUser() u: AuthUser, @Param('id') id: string, @ZBody(SectionTitleSchema) b: z.output<typeof SectionTitleSchema>) {
    return this.svc.addSection(u, id, b.title);
  }

  @Put('courses/:id/curriculum-order')
  @ApiOperation({ summary: 'Drag-and-drop reordering of sections and lessons' })
  reorder(@CurrentUser() u: AuthUser, @Param('id') id: string, @ZBody(ReorderCurriculumSchema) b: z.output<typeof ReorderCurriculumSchema>) {
    return this.svc.reorder(u, id, b);
  }

  @Patch('sections/:id')
  renameSection(@CurrentUser() u: AuthUser, @Param('id') id: string, @ZBody(SectionTitleSchema) b: z.output<typeof SectionTitleSchema>) {
    return this.svc.renameSection(u, id, b.title);
  }

  @Delete('sections/:id')
  deleteSection(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.svc.deleteSection(u, id);
  }

  @Post('lessons')
  addLesson(@CurrentUser() u: AuthUser, @ZBody(CreateLessonSchema) b: z.output<typeof CreateLessonSchema>) {
    return this.svc.addLesson(u, b);
  }

  @Patch('lessons/:id')
  updateLesson(@CurrentUser() u: AuthUser, @Param('id') id: string, @ZBody(UpdateLessonSchema) b: z.output<typeof UpdateLessonSchema>) {
    return this.svc.updateLesson(u, id, b);
  }

  @Delete('lessons/:id')
  deleteLesson(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.svc.deleteLesson(u, id);
  }

  @Put('lessons/:id/quiz')
  @ApiOperation({ summary: 'Quiz builder: save all questions (multiple choice, true/false)' })
  saveQuiz(@CurrentUser() u: AuthUser, @Param('id') id: string, @ZBody(SaveQuizSchema) b: z.output<typeof SaveQuizSchema>) {
    return this.svc.saveQuiz(u, id, b);
  }
}
