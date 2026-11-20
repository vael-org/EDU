import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { CategoryDto, CourseDetailDto, ListCoursesQuerySchema, Paginated, CourseCardDto, ReviewDto } from '@edu/shared';
import type { z } from 'zod';
import { AppException } from '../../common/app-exception';
import type { AuthUser } from '../../common/decorators/auth';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { courseCardInclude, CoursePresenter } from './course.presenter';

const SORTS: Record<string, Prisma.CourseOrderByWithRelationInput[]> = {
  popular: [{ enrollmentCount: 'desc' }, { ratingAvg: 'desc' }],
  newest: [{ publishedAt: 'desc' }],
  rating: [{ ratingAvg: 'desc' }, { ratingCount: 'desc' }],
  price_asc: [{ isFree: 'desc' }, { priceEur: 'asc' }],
  price_desc: [{ priceEur: 'desc' }],
};

@Injectable()
export class CatalogService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly presenter: CoursePresenter,
  ) {}

  async categories(): Promise<CategoryDto[]> {
    const rows = await this.prisma.category.findMany({
      where: { isActive: true },
      orderBy: { position: 'asc' },
      include: { _count: { select: { courses: { where: { status: 'PUBLISHED', deletedAt: null } } } } },
    });
    return rows.map((c) => ({ id: c.id, slug: c.slug, nameEn: c.nameEn, nameNl: c.nameNl, icon: c.icon, courseCount: c._count.courses }));
  }

  async list(q: z.output<typeof ListCoursesQuerySchema>): Promise<Paginated<CourseCardDto>> {
    const where: Prisma.CourseWhereInput = {
      status: 'PUBLISHED',
      deletedAt: null,
      ...(q.q && {
        OR: [
          { title: { contains: q.q, mode: 'insensitive' } },
          { subtitle: { contains: q.q, mode: 'insensitive' } },
          { instructor: { name: { contains: q.q, mode: 'insensitive' } } },
          { category: { nameEn: { contains: q.q, mode: 'insensitive' } } },
        ],
      }),
      ...(q.category && { category: { slug: q.category } }),
      ...(q.level && { level: q.level }),
      ...(q.language && { language: q.language }),
      ...(q.price && { isFree: q.price === 'free' }),
      ...(q.minRating && { ratingAvg: { gte: q.minRating } }),
    };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.course.count({ where }),
      this.prisma.course.findMany({
        where,
        include: courseCardInclude,
        orderBy: SORTS[q.sort],
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
      }),
    ]);
    return { total, page: q.page, pageSize: q.pageSize, items: rows.map((c) => this.presenter.card(c)) };
  }

  async detail(slug: string, viewer?: AuthUser): Promise<CourseDetailDto> {
    const c = await this.prisma.course.findFirst({
      where: { slug, deletedAt: null },
      include: {
        ...courseCardInclude,
        instructor: { select: { id: true, name: true, avatarKey: true, instructorProfile: { select: { headline: true, bio: true } } } },
        sections: {
          orderBy: { position: 'asc' },
          include: { lessons: { orderBy: { position: 'asc' }, select: { id: true, title: true, type: true, durationSec: true, isPreview: true } } },
        },
      },
    });
    const isOwner = !!viewer && c?.instructorId === viewer.id;
    // Unpublished courses are visible only to their instructor and admins (previewCourse).
    if (!c || (c.status !== 'PUBLISHED' && !isOwner && viewer?.role !== 'ADMIN')) throw AppException.notFound('Course');

    const [instructorStats, breakdown, enrollment, cart, myReview] = await Promise.all([
      this.prisma.course.aggregate({
        where: { instructorId: c.instructorId, status: 'PUBLISHED', deletedAt: null },
        _count: true,
        _sum: { enrollmentCount: true },
      }),
      this.prisma.review.groupBy({ by: ['rating'], where: { courseId: c.id, status: 'VISIBLE' }, _count: true }),
      viewer ? this.prisma.enrollment.findUnique({ where: { userId_courseId: { userId: viewer.id, courseId: c.id } } }) : null,
      viewer ? this.prisma.cartItem.findUnique({ where: { userId_courseId: { userId: viewer.id, courseId: c.id } } }) : null,
      viewer ? this.prisma.review.findUnique({ where: { userId_courseId: { userId: viewer.id, courseId: c.id } } }) : null,
    ]);

    const ratingBreakdown = { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 } as CourseDetailDto['ratingBreakdown'];
    for (const b of breakdown) ratingBreakdown[String(b.rating) as keyof typeof ratingBreakdown] = b._count;
    const lessons = c.sections.flatMap((s) => s.lessons);

    return {
      ...this.presenter.card(c),
      description: c.description,
      outcomes: c.outcomes,
      requirements: c.requirements,
      updatedAt: c.updatedAt.toISOString(),
      previewLessonId: lessons.find((l) => l.isPreview && l.type === 'VIDEO')?.id ?? null,
      instructorProfile: {
        headline: c.instructor.instructorProfile?.headline ?? null,
        bio: c.instructor.instructorProfile?.bio ?? null,
        courseCount: instructorStats._count,
        studentCount: instructorStats._sum.enrollmentCount ?? 0,
      },
      sections: c.sections.map((s) => ({ id: s.id, title: s.title, lessons: s.lessons })),
      ratingBreakdown,
      viewer: {
        enrolled: enrollment?.status === 'ACTIVE',
        inCart: !!cart,
        isOwner,
        myReview: myReview ? { rating: myReview.rating, body: myReview.body } : null,
      },
    };
  }

  async reviews(slug: string, page: number, pageSize: number): Promise<Paginated<ReviewDto>> {
    const course = await this.prisma.course.findFirst({ where: { slug }, select: { id: true } });
    if (!course) throw AppException.notFound('Course');
    const where = { courseId: course.id, status: 'VISIBLE' as const };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.review.count({ where }),
      this.prisma.review.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { user: { select: { id: true, name: true, avatarKey: true } } },
      }),
    ]);
    return {
      total,
      page,
      pageSize,
      items: rows.map((r) => ({ id: r.id, rating: r.rating, body: r.body, createdAt: r.createdAt.toISOString(), user: this.presenter.person(r.user) })),
    };
  }
}
