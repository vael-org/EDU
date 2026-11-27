import { UserSquare } from 'lucide-react';
import Link from 'next/link';
import { APPLICATION_FIELDS, fieldLabel, type MyApplicationDto, type PublicPortfolioDto, type SupportTicketDto } from '@edu/shared';
import { EmptyState } from '@/components/empty-state';
import { PortfolioView } from '@/components/portfolio-view';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { api } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { requireRole } from '@/lib/me';
import { ChangeRequestForm, CopyLink } from './portfolio-actions';

export const metadata = { title: 'My portfolio · Studio' };

const ENUMS: Record<string, Record<string, string>> = {
  country: { NL: 'Netherlands', BE: 'Belgium', DE: 'Germany', OTHER_EU: 'Other EU country', NON_EU: 'Outside the EU' },
  teachingLevel: { NONE: 'No teaching yet', SOME: 'Some teaching', PROFESSIONAL: 'Professional teacher' },
  trader: { BUSINESS: 'Business (KvK registered)', PRIVATE: 'Private individual' },
};
const FILE_FIELD: Record<string, string> = { cv: 'CV', certificateFiles: 'CERTIFICATE', sample: 'SAMPLE_VIDEO' };

/** After approval: the public portfolio, the private application details, and change requests to the team. */
export default async function StudioPortfolio() {
  const me = await requireRole('INSTRUCTOR', 'ADMIN');
  const mine = await api<MyApplicationDto>('/me/instructor-application');
  if (me.role !== 'INSTRUCTOR' || !mine.slug) {
    return (
      <EmptyState
        icon={UserSquare}
        title="No portfolio yet"
        body={me.role === 'ADMIN' ? 'Portfolios belong to lecturers who applied through "Teach on EDU".' : 'Your account was given Studio access directly, so there is no portfolio. Ask EDU Support if you want one.'}
        action={me.role === 'INSTRUCTOR' ? <Button asChild variant="outline"><Link href="/studio/support">Support</Link></Button> : undefined}
      />
    );
  }
  const [portfolio, tickets] = await Promise.all([api<PublicPortfolioDto>(`/instructors/${mine.slug}`), api<SupportTicketDto[]>('/support')]);
  const changes = tickets.filter((t) => t.category === 'PORTFOLIO_CHANGE');
  const a = mine.application as Record<string, unknown>;
  const privateRows = APPLICATION_FIELDS.filter((x) => x.visibility === 'private');
  const value = (k: string) => {
    if (FILE_FIELD[k] && (k !== 'sample' || a.sampleMode === 'UPLOAD')) return mine.files.filter((f) => f.kind === FILE_FIELD[k]).map((f) => f.name).join(', ') || '—';
    if (k === 'sample') return (a.sampleLink as string) || '—';
    const v = a[k];
    if (typeof v === 'boolean') return v ? 'Yes' : 'No';
    if (typeof v === 'string' && ENUMS[k]) return ENUMS[k][v] ?? v;
    return v === undefined || v === null || v === '' ? '—' : String(v);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">My portfolio</h1>
          <p className="text-sm text-muted-foreground">Your public instructor page, published by the EDU team after approval.</p>
        </div>
        <div className="flex gap-2">
          <CopyLink path={`/instructors/${mine.slug}`} />
          <Button asChild variant="outline"><Link href={`/instructors/${mine.slug}`} target="_blank">View public page</Link></Button>
        </div>
      </div>
      <div role="status" className="rounded-md border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
        <strong>Live.</strong> Approved and published {mine.publishedAt ? formatDate(mine.publishedAt) : ''}{mine.reference ? ` · Reference ${mine.reference}` : ''}
      </div>
      <Tabs defaultValue="public">
        <TabsList aria-label="Portfolio sections">
          <TabsTrigger value="public">Public portfolio</TabsTrigger>
          <TabsTrigger value="private">Application details (private)</TabsTrigger>
          <TabsTrigger value="changes">Change requests{changes.some((c) => c.status !== 'RESOLVED') ? ' •' : ''}</TabsTrigger>
        </TabsList>
        <TabsContent value="public">
          <Card className="p-6"><PortfolioView p={portfolio} /></Card>
        </TabsContent>
        <TabsContent value="private">
          <Card className="space-y-4 p-6">
            <p role="note" className="rounded-md bg-secondary p-3 text-sm">Private. Only you and the EDU team can see these details. They are never shown on your portfolio.</p>
            <dl className="divide-y text-sm">
              {privateRows.map((r) => (
                <div key={r.key} className="grid gap-2 py-2 sm:grid-cols-[220px_minmax(0,1fr)]">
                  <dt className="text-muted-foreground">{r.label}</dt>
                  <dd className="break-words">{value(r.key)}</dd>
                </div>
              ))}
            </dl>
          </Card>
        </TabsContent>
        <TabsContent value="changes">
          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="p-6">
              <h2 className="font-semibold">Request a change</h2>
              <p className="mt-1 text-sm text-muted-foreground">The EDU team manages your published portfolio and applies the change for you. For a new photo or a different category, write to <Link className="text-primary hover:underline" href="/studio/support">Support</Link>.</p>
              <ChangeRequestForm />
            </Card>
            <Card className="p-6">
              <h2 className="mb-3 font-semibold">History</h2>
              {changes.length === 0 ? (
                <p className="text-sm text-muted-foreground">No change requests yet.</p>
              ) : (
                <ul className="space-y-3">
                  {changes.map((t) => (
                    <li key={t.id} className="flex items-start justify-between gap-3 text-sm">
                      <Link href={`/studio/support/${t.id}`} className="min-w-0 hover:underline">
                        <span className="font-medium">{t.field ? fieldLabel(t.field) : t.subject}</span>
                        <span className="block text-xs text-muted-foreground">Sent {formatDate(t.createdAt)}{t.resolutionNote ? ` · ${t.resolutionNote}` : ''}</span>
                      </Link>
                      <StatusBadge status={t.status} label={t.status === 'RESOLVED' ? 'Done' : t.status === 'ANSWERED' ? 'Replied' : 'Pending review'} />
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
