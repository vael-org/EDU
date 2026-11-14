import Link from 'next/link';
import type { CourseCardDto, Currency } from '@edu/shared';
import { formatDuration, formatNumber } from '@/lib/format';
import { CourseCover } from './course-cover';
import { Price } from './price';
import { RatingStars } from './rating-stars';

export function CourseCard({ course, currency, freeLabel, levelLabel }: { course: CourseCardDto; currency: Currency; freeLabel: string; levelLabel: string }) {
  return (
    <Link
      href={`/courses/${course.slug}`}
      className="group flex flex-col overflow-hidden rounded-xl border bg-card shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className="overflow-hidden">
        <CourseCover title={course.title} slug={course.slug} icon={course.category?.icon} src={course.thumbnailUrl} className="transition-transform duration-300 group-hover:scale-[1.03]" />
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-4">
        <h3 className="line-clamp-2 font-semibold leading-snug group-hover:text-primary">{course.title}</h3>
        <p className="text-xs text-muted-foreground">{course.instructor.name}</p>
        {course.ratingCount > 0 ? (
          <div className="flex items-center gap-1.5 text-sm">
            <span className="font-semibold text-amber-700 dark:text-amber-400">{course.ratingAvg.toFixed(1)}</span>
            <RatingStars value={course.ratingAvg} />
            <span className="text-xs text-muted-foreground">({formatNumber(course.ratingCount)})</span>
          </div>
        ) : (
          <span className="text-xs font-medium text-primary">New</span>
        )}
        <p className="text-xs text-muted-foreground">
          {formatDuration(course.totalDurationSec)} · {course.lessonCount} lessons · {levelLabel}
        </p>
        <div className="mt-auto pt-2">
          <Price course={course} currency={currency} freeLabel={freeLabel} className="text-base" />
        </div>
      </div>
    </Link>
  );
}
