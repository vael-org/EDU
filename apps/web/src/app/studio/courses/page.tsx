import { BookOpen } from 'lucide-react';
import Link from 'next/link';
import { CourseCover } from '@/components/course-cover';
import { EmptyState } from '@/components/empty-state';
import { StatusBadge } from '@/components/status-badge';
import { Card } from '@/components/ui/card';
import { api } from '@/lib/api';
import { formatDate, formatMoney } from '@/lib/format';
import { NewCourseButton } from '../new-course-button';
import type { StudioCourse } from '../types';

export const metadata = { title: 'Courses · Studio' };

export default async function StudioCourses() {
  const [courses, categories] = await Promise.all([api<StudioCourse[]>('/instructor/courses'), api<{ id: string; nameEn: string }[]>('/categories')]);
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold tracking-tight">Your courses</h1>
        <NewCourseButton categories={categories} />
      </div>
      {courses.length === 0 ? (
        <EmptyState icon={BookOpen} title="No courses yet" body="Create your first course to get started." />
      ) : (
        <div className="space-y-3">
          {courses.map((c) => (
            <Link key={c.id} href={`/studio/courses/${c.id}`}>
              <Card className="flex items-center gap-4 p-3 transition-shadow hover:shadow-md">
                <div className="w-36 shrink-0 overflow-hidden rounded-md"><CourseCover title={c.title} slug={c.slug} icon={c.category?.icon} src={c.thumbnailUrl} size="sm" /></div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{c.title}</p>
                  <p className="text-xs text-muted-foreground">{c.lessonCount} lessons · updated {formatDate(c.updatedAt)}</p>
                  {c.status === 'REJECTED' && c.rejectionReason && <p className="mt-1 line-clamp-1 text-xs text-destructive">Reviewer: {c.rejectionReason}</p>}
                </div>
                <div className="hidden text-right text-sm sm:block">
                  <p className="font-medium tabular-nums">{c.enrollmentCount} students</p>
                  <p className="text-xs text-muted-foreground">{c.isFree ? 'Free' : `${formatMoney(c.priceUsd, 'USD')} · ${formatMoney(c.priceMmk, 'MMK')}`}</p>
                </div>
                <StatusBadge status={c.status} />
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
