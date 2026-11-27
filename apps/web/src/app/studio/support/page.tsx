import { LifeBuoy } from 'lucide-react';
import Link from 'next/link';
import { SUPPORT_CATEGORY_LABELS, type SupportTicketDto } from '@edu/shared';
import { EmptyState } from '@/components/empty-state';
import { StatusBadge } from '@/components/status-badge';
import { Card } from '@/components/ui/card';
import { api } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { requireRole } from '@/lib/me';
import { NewRequest } from './new-request';

export const metadata = { title: 'Support · Studio' };

const STATUS_TEXT: Record<string, string> = { OPEN: 'Waiting for EDU Support', ANSWERED: 'EDU Support replied', RESOLVED: 'Resolved' };

/** Lecturers write to the EDU team here: questions, payouts, complaints. */
export default async function StudioSupport() {
  const me = await requireRole('INSTRUCTOR', 'ADMIN');
  if (me.role === 'ADMIN') {
    return <EmptyState icon={LifeBuoy} title="Support is for lecturers" body="As an admin you answer lecturers' requests in the admin console." action={<Link className="text-primary hover:underline" href="/admin/support">Open admin support</Link>} />;
  }
  const [tickets, courses] = await Promise.all([api<SupportTicketDto[]>('/support'), api<{ id: string; title: string }[]>('/instructor/courses')]);
  const requests = tickets.filter((t) => t.category !== 'PORTFOLIO_CHANGE');
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Support</h1>
          <p className="text-sm text-muted-foreground">Questions, payout issues or a complaint? Write to the EDU team; you get a notification when they reply.</p>
        </div>
        <NewRequest courses={courses.map((c) => ({ id: c.id, title: c.title }))} />
      </div>
      {requests.length === 0 ? (
        <EmptyState icon={LifeBuoy} title="No requests yet" body="Start a new request and the EDU team will reply here." />
      ) : (
        <div className="space-y-3">
          {requests.map((t) => (
            <Link key={t.id} href={`/studio/support/${t.id}`} className="block">
              <Card className="flex flex-wrap items-center gap-3 p-4 transition-colors hover:bg-secondary/50">
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 font-medium">
                    {t.subject}
                    {t.unread > 0 && <span className="rounded-full bg-primary px-2 text-xs text-primary-foreground">{t.unread} new</span>}
                  </p>
                  <p className="text-sm text-muted-foreground">{SUPPORT_CATEGORY_LABELS[t.category]}{t.course ? ` · ${t.course.title}` : ''} · {STATUS_TEXT[t.status]}</p>
                </div>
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
