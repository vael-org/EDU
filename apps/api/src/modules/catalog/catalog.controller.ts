import { Controller, Get, Param } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ListCoursesQuerySchema, PaginationSchema } from '@edu/shared';
import type { z } from 'zod';
import { AuthUser, CurrentUser, Public } from '../../common/decorators/auth';
import { ZQuery } from '../../common/decorators/zod';
import { CatalogService } from './catalog.service';

@ApiTags('catalog')
@Controller()
@Public()
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get('categories')
  @ApiOperation({ summary: 'getCategories (with published course counts)' })
  categories() {
    return this.catalog.categories();
  }

  @Get('courses')
  @ApiOperation({ summary: 'listCourses / searchCourses: filter, sort, paginate' })
  list(@ZQuery(ListCoursesQuerySchema) q: z.output<typeof ListCoursesQuerySchema>) {
    return this.catalog.list(q);
  }

  @Get('courses/:slug')
  @ApiOperation({ summary: 'getCourseDetail: syllabus, instructor, ratings, viewer state' })
  detail(@Param('slug') slug: string, @CurrentUser() user?: AuthUser) {
    return this.catalog.detail(slug, user);
  }

  @Get('courses/:slug/reviews')
  reviews(@Param('slug') slug: string, @ZQuery(PaginationSchema) q: z.output<typeof PaginationSchema>) {
    return this.catalog.reviews(slug, q.page, Math.min(q.pageSize, 20));
  }
}
