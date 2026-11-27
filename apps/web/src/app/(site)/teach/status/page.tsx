import { CheckCircle2, Circle, Clock, MessageSquareWarning, XCircle } from 'lucide-react';
import Link from 'next/link';
import { fieldLabel, type MyApplicationDto } from '@edu/shared';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { api } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { getMe } from '@/lib/me';

export const metadata = { title: 'Application status · Teach on EDU' };

const STATUS_LABEL: Record<string, string> = {
  DRAFT: 'Not submitted yet',
  PENDING: 'Waiting for review',
  CHANGES_REQUESTED: 'Sent back for changes',
  APPROVED: 'Approved',
  REJECTED: 'Not approved',
};
const EVENT: Record<string, string> = {
  'instructor.application_submit': 'Submitted',
  'instructor.request_changes': 'Sent back for changes',
  'instructor.approve': 'Approved: portfolio published, Studio opened',
  'instructor.reject': 'Not approved',
};

/** Where a lecturer's application stands, what happens next, and what has happened so far. */
export default async function ApplicationStatusPage() {
  await getMe();
  const app = await api<MyApplicationDto>('/me/instructor-application');
  const comments = Object.entries(app.comments ?? {}).filter(([k]) => k !== '_general');

  if (!app.status) {
    return (
      <div className="container-page max-w-2xl py-16">
        <Card className="p-8 text-center">
          <h1 className="text-2xl font-bold">No application yet</h1>
          <p className="mt-2 text-muted-foreground">Fill in your portfolio to apply as an instructor.</p>
          <Button asChild className="mt-6"><Link href="/teach">Start your application</Link></Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="container-page max-w-3xl space-y-6 py-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-muted-foreground">Teach on EDU</p>
          <h1 className="text-2xl font-bold tracking-tight">Your application</h1>
        </div>
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <StatusBadge status={app.status} label={STATUS_LABEL[app.status]} />
          {app.reference && <span>Reference {app.reference}</span>}
        </div>
      </div>

      <Card className="space-y-4 p-6" role="status">
        {app.status === 'DRAFT' && (
          <Step icon={<Circle className="h-6 w-6 text-muted-foreground" />} title="Not submitted yet">
            <p>Finish the required parts and submit when you're ready. {app.missing.length > 0 && `${app.missing.length} part${app.missing.length === 1 ? ' is' : 's are'} still missing.`}</p>
            <Button asChild className="mt-4"><Link href="/teach">Continue your application</Link></Button>
          </Step>
        )}
        {app.status === 'PENDING' && (
          <Step icon={<Clock className="h-6 w-6 text-amber-600" />} title="The EDU team is reviewing your application">
            <p>Submitted {app.submittedAt ? formatDate(app.submittedAt, 'en') : ''}. Your application is locked while it's reviewed. You get a notification here when the team decides, and an email if your account has a verified email address.</p>
          </Step>
        )}
        {app.status === 'CHANGES_REQUESTED' && (
          <Step icon={<MessageSquareWarning className="h-6 w-6 text-amber-600" />} title="The EDU team asked for changes">
            {app.comments?._general && <p>“{app.comments._general}”</p>}
            {comments.length > 0 && (
              <ul className="mt-2 space-y-1.5">
                {comments.map(([k, v]) => <li key={k}><strong>{fieldLabel(k)}:</strong> {v}</li>)}
              </ul>
            )}
            <Button asChild className="mt-4"><Link href="/teach">Fix and submit again</Link></Button>
          </Step>
        )}
        {app.status === 'APPROVED' && (
          <Step icon={<CheckCircle2 className="h-6 w-6 text-emerald-600" />} title="You're approved as an instructor">
            <p>Your portfolio is public and Studio is open. Create your first course whenever you're ready.</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button asChild><Link href="/studio">Open Studio</Link></Button>
              <Button asChild variant="outline"><Link href="/studio/portfolio">My portfolio</Link></Button>
              {app.slug && <Button asChild variant="outline"><Link href={`/instructors/${app.slug}`}>View public page</Link></Button>}
            </div>
          </Step>
        )}
        {app.status === 'REJECTED' && (
          <Step icon={<XCircle className="h-6 w-6 text-rose-600" />} title="Your application was not approved">
            {app.rejectionReason && <p>Reason: {app.rejectionReason}</p>}
            <p className="mt-1">You can change your application and apply again. Applications that aren't approved are deleted after 4 weeks.</p>
            <Button asChild className="mt-4"><Link href="/teach">Start a new application</Link></Button>
          </Step>
        )}
        {app.status !== 'APPROVED' && app.status !== 'PENDING' && (
          <p className="text-xs text-muted-foreground">You can submit {app.submitsLeftToday} more time{app.submitsLeftToday === 1 ? '' : 's'} today.</p>
        )}
      </Card>

      <Card className="p-6">
        <h2 className="mb-3 font-semibold">Timeline</h2>
        {app.history.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing yet. Your submission appears here.</p>
        ) : (
          <ol className="space-y-3 border-l pl-5">
            {app.history.map((h, i) => (
              <li key={i} className="relative text-sm">
                <span className="absolute -left-[26px] top-1 h-2.5 w-2.5 rounded-full bg-primary" aria-hidden />
                <p className="font-medium">{EVENT[h.action] ?? h.action}</p>
                <p className="text-muted-foreground">{new Date(h.at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}{h.note ? ` · “${h.note}”` : ''}</p>
              </li>
            ))}
          </ol>
        )}
      </Card>
    </div>
  );
}

function Step({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-4">
      <span className="mt-0.5 shrink-0">{icon}</span>
      <div className="min-w-0 text-sm">
        <h2 className="mb-1 text-lg font-semibold">{title}</h2>
        {children}
      </div>
    </div>
  );
}
