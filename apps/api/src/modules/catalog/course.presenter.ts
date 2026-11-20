import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { CourseCardDto } from '@edu/shared';
import { StorageService } from '../../infra/storage/storage.service';

export const courseCardInclude = {
  category: { select: { slug: true, nameEn: true, nameNl: true, icon: true } },
  instructor: { select: { id: true, name: true, avatarKey: true } },
} satisfies Prisma.CourseInclude;
export type CourseWithCard = Prisma.CourseGetPayload<{ include: typeof courseCardInclude }>;

/** Media keys may be absolute URLs (sample streams, external images) or object keys in our bucket. */
@Injectable()
export class MediaUrls {
  constructor(private readonly storage: StorageService) {}
  url(key: string | null | undefined): string | null {
    if (!key) return null;
    // absolute URLs (sample streams) and site-relative paths (/demo/...) pass through
    return /^https?:\/\//.test(key) || key.startsWith('/') ? key : this.storage.publicUrl(key);
  }
}

@Injectable()
export class CoursePresenter {
  constructor(private readonly media: MediaUrls) {}

  card(c: CourseWithCard): CourseCardDto {
    return {
      id: c.id,
      slug: c.slug,
      title: c.title,
      subtitle: c.subtitle,
      thumbnailUrl: this.media.url(c.thumbnailKey),
      level: c.level,
      language: c.language === 'NL' ? 'NL' : 'EN', // legacy MY → EN
      status: c.status,
      isFree: c.isFree,
      priceEur: c.priceEur,
      ratingAvg: Number(c.ratingAvg),
      ratingCount: c.ratingCount,
      enrollmentCount: c.enrollmentCount,
      lessonCount: c.lessonCount,
      totalDurationSec: c.totalDurationSec,
      category: c.category,
      instructor: { id: c.instructor.id, name: c.instructor.name, avatarUrl: this.media.url(c.instructor.avatarKey) },
      publishedAt: c.publishedAt?.toISOString() ?? null,
    };
  }

  person(u: { id: string; name: string; avatarKey: string | null }) {
    return { id: u.id, name: u.name, avatarUrl: this.media.url(u.avatarKey) };
  }
}
