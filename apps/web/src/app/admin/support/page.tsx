import { LifeBuoy } from 'lucide-react';
import Link from 'next/link';
import { SUPPORT_CATEGORY_LABELS, SupportCategorySchema, type SupportTicketDto } from '@edu/shared';
import { EmptyState } from '@/components/empty-state';
import { StatusBadge } from '@/components/status-badge';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { api } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';

export const metadata = { title: 'Support · Admin' };

const TABS = [['OPEN', 'Open'], ['ANSWERED', 'Answered'], ['RESOLVED', 'Resolved']] as const;

/** Lecturers' support requests, complaints and portfolio change requests. Open = waiting for the team. */
export default async function AdminSupport({ searchParams }: { searchParams: { status?: string; category?: string } }) {
  const status = TABS.some(([s]) => s === searchParams.status) ? searchParams.status! : 'OPEN';
  const category = SupportCategorySchema.safeParse(searchParams.category).success ? searchParams.category! : '';
  const rows = await api<SupportTicketDto[]>(`/admin/support?status=${status}${category ? `&category=${category}` : ''}`);
  const qs = (s: string, c: string) => `/admin/support?status=${s}${c ? `&category=${c}` : ''}`;
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Support</h1>
        <p className="text-sm text-muted-foreground">Requests and complaints from lecturers. Replies are signed "EDU Support". Only the team closes a request.</p>
      </div>
      <nav className="flex gap-1 overflow-x-auto border-b" aria-label="Status">
        {TABS.map(([s, label]) => (
          <Link key={s} href={qs(s, category)} aria-current={s === status ? 'page' : undefined}
            className={cn('-mb-px shrink-0 border-b-2 px-3 py-2.5 text-sm font-medium', s === status ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground')}>{label}</Link>
        ))}
      </nav>
      <div className="flex flex-wrap gap-2" aria-label="Category">
        <Link href={qs(status, '')} className={cn('rounded-full border px-3 py-1 text-xs', !category ? 'border-primary bg-accent font-medium' : 'hover:bg-secondary')}>All</Link>
        {SupportCategorySchema.options.map((c) => (
          <Link key={c} href={qs(status, c)} className={cn('rounded-full border px-3 py-1 text-xs', category === c ? 'border-primary bg-accent font-medium' : 'hover:bg-secondary')}>{SUPPORT_CATEGORY_LABELS[c]}</Link>
        ))}
      </div>
      {rows.length === 0 ? (
        <EmptyState icon={LifeBuoy} title="Nothing here" body={status === 'OPEN' ? 'No requests are waiting for the team.' : undefined} />
      ) : (
        <div className="space-y-3">
          {rows.map((t) => (
            <Link key={t.id} href={`/admin/support/${t.id}`} className="block">
              <Card className="flex flex-wrap items-center gap-3 p-4 transition-colors hover:bg-secondary/50">
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 font-medium">
                    {t.subject}
                    {t.unread > 0 && <span className="rounded-full bg-primary px-2 text-xs text-primary-foreground">{t.unread} new</span>}
                  </p>
                  <p className="truncate text-sm text-muted-foreground">{t.instructor?.name}{t.course ? ` · ${t.course.title}` : ''}</p>
                </div>
                <Badge variant={t.category === 'COMPLAINT' ? 'destructive' : 'outline'}>{SUPPORT_CATEGORY_LABELS[t.category]}</Badge>
                <StatusBadge status={t.status} />
                <span className="text-xs text-muted-foreground">{formatDate(t.lastMessageAt)}</span>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
