import { Flag } from 'lucide-react';
import Link from 'next/link';
import { EmptyState } from '@/components/empty-state';
import { StatusBadge } from '@/components/status-badge';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { api } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { ResolveActions } from './resolve-actions';

export const metadata = { title: 'Reports · Admin' };

interface Person { id: string; name: string; avatarUrl: string | null; contact: string | null }
interface ReportRow {
  id: string;
  targetType: string;
  reason: string;
  details: string | null;
  status: string;
  resolution: string | null;
  resolvedBy: string | null;
  resolvedAt: string | null;
  createdAt: string;
  reporter: Person;
  reportedUser: (Person & { role: string; status: string; reportsTotal: number; reportsOpen: number }) | null;
  context: { title: string; body?: string; link?: string; hidden?: boolean; thread?: { from: string; body: string; reported: boolean }[] };
}

const TABS = [['OPEN', 'Open'], ['RESOLVED', 'Action taken'], ['DISMISSED', 'Dismissed']] as const;
const TARGET: Record<string, string> = { LESSON: 'Lesson video', COURSE: 'Course', REVIEW: 'Review', LESSON_QUESTION: 'Q&A question', LESSON_ANSWER: 'Q&A reply', MESSAGE: 'Chat message', USER: 'User' };
const REASON: Record<string, string> = { INAPPROPRIATE: 'Inappropriate', COPYRIGHT: 'Copyright', SPAM: 'Spam', HARASSMENT: 'Harassment', MISLEADING: 'Misleading', OTHER: 'Other' };

export default async function AdminReports({ searchParams }: { searchParams: { status?: string } }) {
  const status = TABS.some(([s]) => s === searchParams.status) ? searchParams.status! : 'OPEN';
  const rows = await api<ReportRow[]>(`/admin/reports?status=${status}`);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Reports</h1>
        <p className="text-sm text-muted-foreground">Content and people reported by learners and instructors. Resolving a report closes every open report about the same thing.</p>
      </div>
      <nav className="flex gap-1 border-b" aria-label="Status">
        {TABS.map(([s, label]) => (
          <Link key={s} href={`/admin/reports?status=${s}`} aria-current={s === status ? 'page' : undefined}
            className={cn('-mb-px border-b-2 px-3 py-2.5 text-sm font-medium', s === status ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground')}>{label}</Link>
        ))}
      </nav>
      {rows.length === 0 ? (
        <EmptyState icon={Flag} title="Nothing here" body={status === 'OPEN' ? 'No reports are waiting for review.' : undefined} />
      ) : (
        <div className="space-y-4">
          {rows.map((r) => (
            <Card key={r.id} className="space-y-4 p-5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline">{TARGET[r.targetType] ?? r.targetType}</Badge>
                <Badge className="border-transparent bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300">{REASON[r.reason] ?? r.reason}</Badge>
                <span className="text-xs text-muted-foreground">Reported {formatDate(r.createdAt)} by {r.reporter.name} ({r.reporter.contact})</span>
              </div>

              <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
                <div className="space-y-2">
                  <p className="font-semibold">
                    {r.context.link ? <Link href={r.context.link} target="_blank" className="hover:text-primary hover:underline">{r.context.title}</Link> : r.context.title}
                    {r.context.hidden && <span className="ml-2 text-xs font-normal text-muted-foreground">(already hidden)</span>}
                  </p>
                  {r.context.thread ? (
                    <div className="space-y-1.5 rounded-lg bg-secondary/50 p-3 text-sm">
                      {r.context.thread.map((m, i) => (
                        <p key={i} className={cn(m.reported && 'rounded bg-rose-100 px-2 py-1 font-medium text-rose-900 dark:bg-rose-950 dark:text-rose-100')}><span className="text-muted-foreground">{m.from}:</span> {m.body}</p>
                      ))}
                    </div>
                  ) : r.context.body ? (
                    <p className="whitespace-pre-wrap rounded-lg bg-secondary/50 p-3 text-sm">{r.context.body}</p>
                  ) : null}
                  {r.details && <p className="text-sm"><span className="font-medium">Reporter says:</span> {r.details}</p>}
                </div>

                {r.reportedUser && (
                  <div className="rounded-lg border p-3 text-sm">
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">Responsible account</p>
                    <div className="mt-2 flex items-center gap-3">
                      <Avatar name={r.reportedUser.name} src={r.reportedUser.avatarUrl} />
                      <div className="min-w-0">
                        <p className="truncate font-medium">{r.reportedUser.name}</p>
                        <p className="truncate text-xs text-muted-foreground">{r.reportedUser.contact}</p>
                      </div>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <Badge variant="outline">{r.reportedUser.role}</Badge>
                      <StatusBadge status={r.reportedUser.status} />
                      <span className={cn('text-xs', r.reportedUser.reportsTotal > 1 ? 'font-semibold text-destructive' : 'text-muted-foreground')}>
                        {r.reportedUser.reportsTotal} report{r.reportedUser.reportsTotal === 1 ? '' : 's'} ({r.reportedUser.reportsOpen} open)
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {r.status === 'OPEN' ? (
                <ResolveActions id={r.id} canHide={r.targetType !== 'USER'} canPunish={!!r.reportedUser && r.reportedUser.status !== 'BANNED'} targetType={r.targetType} />
              ) : (
                <p className="border-t pt-3 text-sm text-muted-foreground"><StatusBadge status={r.status} /> {r.resolution} · {r.resolvedBy} · {r.resolvedAt && formatDate(r.resolvedAt)}</p>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
