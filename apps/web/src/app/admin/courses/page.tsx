import { ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import type { CourseCardDto } from '@edu/shared';
import { CourseCover } from '@/components/course-cover';
import { EmptyState } from '@/components/empty-state';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { api } from '@/lib/api';
import { formatDate, formatMoney } from '@/lib/format';
import { cn } from '@/lib/utils';
import { ModerationActions } from './moderation-actions';

export const metadata = { title: 'Course review · Admin' };
type Row = CourseCardDto & { submittedAt: string | null; rejectionReason: string | null };
const TABS = [['PENDING_REVIEW', 'Waiting for review'], ['PUBLISHED', 'Published'], ['REJECTED', 'Rejected'], ['UNPUBLISHED', 'Unpublished']] as const;

export default async function AdminCourses({ searchParams }: { searchParams: { status?: string } }) {
  const status = TABS.some(([s]) => s === searchParams.status) ? searchParams.status! : 'PENDING_REVIEW';
  const rows = await api<Row[]>(`/admin/courses?status=${status}`);
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold tracking-tight">Course review</h1>
      <nav className="flex gap-1 border-b" aria-label="Status">
        {TABS.map(([s, label]) => (
          <Link key={s} href={`/admin/courses?status=${s}`} aria-current={s === status ? 'page' : undefined}
            className={cn('-mb-px border-b-2 px-3 py-2.5 text-sm font-medium', s === status ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground')}>{label}</Link>
        ))}
      </nav>
      {rows.length === 0 ? (
        <EmptyState icon={ShieldCheck} title="Nothing here" body={status === 'PENDING_REVIEW' ? 'No courses are waiting for review.' : undefined} />
      ) : (
        <div className="space-y-3">
          {rows.map((c) => (
            <Card key={c.id} className="flex flex-wrap items-center gap-4 p-4">
              <div className="w-40 shrink-0 overflow-hidden rounded-md"><CourseCover title={c.title} slug={c.slug} icon={c.category?.icon} src={c.thumbnailUrl} size="sm" /></div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2"><p className="font-semibold">{c.title}</p><StatusBadge status={c.status} /></div>
                <p className="text-sm text-muted-foreground">{c.instructor.name} · {c.category?.nameEn ?? 'No category'} · {c.lessonCount} lessons · {c.isFree ? 'Free' : `${formatMoney(c.priceUsd, 'USD')} / ${formatMoney(c.priceMmk, 'MMK')}`}</p>
                {c.submittedAt && <p className="text-xs text-muted-foreground">Submitted {formatDate(c.submittedAt)}</p>}
                {c.rejectionReason && <p className="mt-1 text-xs text-destructive">Reason: {c.rejectionReason}</p>}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button asChild variant="outline" size="sm"><Link href={`/courses/${c.slug}`} target="_blank">Preview</Link></Button>
                <ModerationActions id={c.id} status={c.status} />
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
