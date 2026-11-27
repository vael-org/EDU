import { UserCheck } from 'lucide-react';
import Link from 'next/link';
import type { AdminApplicationListItem } from '@edu/shared';
import { EmptyState } from '@/components/empty-state';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { api } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';

export const metadata = { title: 'Applications · Admin' };

const TABS = [['PENDING', 'Waiting'], ['CHANGES_REQUESTED', 'Sent back'], ['APPROVED', 'Approved'], ['REJECTED', 'Rejected']] as const;

export default async function AdminApplications({ searchParams }: { searchParams: { status?: string } }) {
  const status = TABS.some(([s]) => s === searchParams.status) ? searchParams.status! : 'PENDING';
  const rows = await api<AdminApplicationListItem[]>(`/admin/applications?status=${status}`);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Applications</h1>
        <p className="text-sm text-muted-foreground">Instructor applications. Approving publishes the public fields as the instructor's portfolio and opens Studio for them.</p>
      </div>
      <nav className="flex gap-1 overflow-x-auto border-b" aria-label="Status">
        {TABS.map(([s, label]) => (
          <Link key={s} href={`/admin/applications?status=${s}`} aria-current={s === status ? 'page' : undefined}
            className={cn('-mb-px shrink-0 border-b-2 px-3 py-2.5 text-sm font-medium', s === status ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground')}>{label}</Link>
        ))}
      </nav>
      {rows.length === 0 ? (
        <EmptyState icon={UserCheck} title="Nothing here" body={status === 'PENDING' ? 'No applications are waiting for review.' : undefined} />
      ) : (
        <div className="space-y-3">
          {rows.map((r) => (
            <Card key={r.userId} className="flex flex-wrap items-center gap-4 p-4">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{r.displayName || r.name} <span className="text-sm font-normal text-muted-foreground">· {r.email ?? 'no email'}</span></p>
                <p className="truncate text-sm text-muted-foreground">{[r.headline, r.category].filter(Boolean).join(' · ') || 'No headline yet'}</p>
              </div>
              <div className="text-right text-xs text-muted-foreground">
                <StatusBadge status={r.status} />
                <p className="mt-1">{r.reference ?? ''}{r.submittedAt ? ` · submitted ${formatDate(r.submittedAt)}` : ''}</p>
              </div>
              <Button asChild size="sm" variant={status === 'PENDING' ? 'default' : 'outline'}><Link href={`/admin/applications/${r.userId}`}>{status === 'PENDING' ? 'Review' : 'Open'}</Link></Button>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
