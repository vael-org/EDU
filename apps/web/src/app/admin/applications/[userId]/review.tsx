'use client';
import { MessageSquarePlus } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import {
  type AdminApplicationDetail,
  APPLICATION_FIELDS,
  APPLICATION_STEPS,
  type ApplicationDraft,
  type ApplicationFileDto,
  type ApplicationFileKind,
  fieldLabel,
  wordCount,
} from '@edu/shared';
import { PortfolioView } from '@/components/portfolio-view';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { ClientApiError, clientApi } from '@/lib/client-api';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';

const ENUMS: Record<string, Record<string, string>> = {
  country: { NL: 'Netherlands', BE: 'Belgium', DE: 'Germany', OTHER_EU: 'Other EU country', NON_EU: 'Outside the EU' },
  teachLanguage: { NL: 'Dutch', EN: 'English', NL_EN: 'Dutch and English' },
  teachingLevel: { NONE: 'No teaching yet', SOME: 'Some teaching', PROFESSIONAL: 'Professional teacher' },
  trader: { BUSINESS: 'Business (KvK registered)', PRIVATE: 'Private individual' },
};
const SPOKEN: Record<string, string> = { NL: 'Dutch', EN: 'English', OTHER: 'Other' };
const FILE_FIELD: Record<string, ApplicationFileKind> = { photo: 'PHOTO', cv: 'CV', certificateFiles: 'CERTIFICATE' };
const ACTIONS: Record<string, string> = {
  'instructor.application_submit': 'Submitted',
  'instructor.request_changes': 'Sent back',
  'instructor.approve': 'Approved',
  'instructor.reject': 'Rejected',
  'instructor.portfolio_edit': 'Portfolio edited',
};
const href = (f: ApplicationFileDto) => (f.url.startsWith('http') ? f.url : `/api/v1${f.url}`);

type Decision = 'approve' | 'send' | 'reject' | null;

export function ApplicationReview({ initial, categories }: { initial: AdminApplicationDetail; categories: { id: string; name: string }[] }) {
  const [d, setD] = useState(initial);
  const [comments, setComments] = useState<Record<string, string>>({});
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [dialog, setDialog] = useState<Decision>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const a = d.application;
  const pending = d.status === 'PENDING';
  const filled = Object.entries(comments).filter(([, v]) => v.trim().length >= 2);

  const value = (k: string): React.ReactNode => {
    if (FILE_FIELD[k]) return <FileList files={d.files.filter((f) => f.kind === FILE_FIELD[k])} />;
    if (k === 'portfolio') return a.portfolioMode === 'FILE' ? <FileList files={d.files.filter((f) => f.kind === 'PORTFOLIO')} /> : <Links urls={a.portfolioLinks ?? []} />;
    if (k === 'sample') {
      if (a.sampleMode === 'UPLOAD') {
        const v = d.files.find((f) => f.kind === 'SAMPLE_VIDEO');
        return v ? <video controls preload="metadata" className="max-h-72 w-full rounded-md bg-black" src={href(v)} /> : '—';
      }
      return a.sampleLink ? <Links urls={[a.sampleLink]} /> : '—';
    }
    if (k === 'website' || k === 'linkedin') return (a[k] as string) ? <Links urls={[a[k] as string]} /> : '—';
    if (k === 'categoryId') return categories.find((c) => c.id === a.categoryId)?.name ?? '—';
    if (k === 'languages') return (a.languages ?? []).map((l) => SPOKEN[l]).join(', ') || '—';
    if (k === 'bio') return a.bio ? <span className="whitespace-pre-line">{a.bio}<span className="mt-1 block text-xs text-muted-foreground">{wordCount(a.bio)} words</span></span> : '—';
    if (k === 'experience') return (a.experience ?? []).filter((x) => x.role).map((x, i) => <div key={i}>{x.role} · {x.organisation} · {x.period}</div>);
    if (k === 'kor') return a.trader === 'BUSINESS' ? (a.kor ? 'Yes' : 'No') : '—';
    const v = (a as Record<string, unknown>)[k];
    if (ENUMS[k] && typeof v === 'string') return ENUMS[k][v] ?? v;
    if (Array.isArray(v)) return v.join(', ') || '—';
    return v === undefined || v === null || v === '' ? '—' : String(v);
  };

  const decide = async () => {
    setBusy(true);
    try {
      const path = `/admin/applications/${d.user.id}`;
      const next =
        dialog === 'approve' ? await clientApi<AdminApplicationDetail>(`${path}/approve`, { method: 'POST', json: text.trim() ? { note: text.trim() } : {} })
        : dialog === 'send' ? await clientApi<AdminApplicationDetail>(`${path}/request-changes`, { method: 'POST', json: { comments: Object.fromEntries(filled.map(([k, v]) => [k, v.trim()])), ...(text.trim() && { note: text.trim() }) } })
        : await clientApi<AdminApplicationDetail>(`${path}/reject`, { method: 'POST', json: { reason: text.trim() } });
      setD(next);
      setDialog(null);
      setText('');
      setComments({});
      setOpen(new Set());
      toast.success(dialog === 'approve' ? 'Approved: portfolio published, Studio open' : dialog === 'send' ? 'Sent back with your comments' : 'Rejected');
    } catch (e) {
      toast.error(e instanceof ClientApiError ? e.message : 'Failed. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{a.displayName || d.user.name}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <StatusBadge status={d.status ?? 'DRAFT'} />
            {d.reference && <span>{d.reference}</span>}
            {d.submittedAt && <span>· submitted {formatDate(d.submittedAt)}</span>}
            <span>· account {d.user.email ?? d.user.phone} ({d.user.role.toLowerCase()}, {d.user.status.toLowerCase()})</span>
          </p>
        </div>
        {d.slug && <Button asChild variant="outline"><Link href={`/instructors/${d.slug}`} target="_blank">View public page</Link></Button>}
      </div>

      {d.rejectionReason && <Note tone="rose">Rejected: {d.rejectionReason}</Note>}
      {d.comments && Object.keys(d.comments).length > 0 && (
        <Note tone="amber">
          <p className="font-medium">Sent back with these comments:</p>
          <ul className="mt-1 list-inside list-disc">{Object.entries(d.comments).map(([k, v]) => <li key={k}><strong>{k === '_general' ? 'Overall' : fieldLabel(k)}:</strong> {v}</li>)}</ul>
        </Note>
      )}

      {d.status === 'APPROVED' && d.portfolio ? (
        <ApprovedView d={d} onSaved={setD} />
      ) : (
        <>
          {pending && <p className="text-sm text-muted-foreground">Use <MessageSquarePlus className="inline h-4 w-4" aria-hidden /> next to a field to leave a comment, then choose <strong>Send back</strong>. The lecturer sees each comment at that field.</p>}
          {APPLICATION_STEPS.slice(0, 6).map((step, i) => (
            <Card key={step} className="p-5">
              <h2 className="mb-3 font-semibold">{i + 1}. {step}</h2>
              <dl className="divide-y">
                {APPLICATION_FIELDS.filter((x) => x.step === i).map((x) => (
                  <div key={x.key} className="py-2.5">
                    <div className="grid gap-2 sm:grid-cols-[200px_minmax(0,1fr)_auto] sm:items-start">
                      <dt className="text-sm text-muted-foreground">{x.label} <span className={cn('ml-1 rounded px-1 text-[10px] font-semibold uppercase', x.visibility === 'public' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300')}>{x.visibility}</span></dt>
                      <dd className="min-w-0 break-words text-sm">{value(x.key)}</dd>
                      {pending && (
                        <Button type="button" variant="ghost" size="sm" aria-expanded={open.has(x.key)} aria-label={`Comment on ${x.label}`}
                          onClick={() => setOpen((s) => new Set(s.has(x.key) ? [...s].filter((k) => k !== x.key) : [...s, x.key]))}>
                          <MessageSquarePlus className={cn('h-4 w-4', comments[x.key]?.trim() && 'text-amber-600')} />
                        </Button>
                      )}
                    </div>
                    {pending && open.has(x.key) && (
                      <Textarea className="mt-2" rows={2} maxLength={1000} aria-label={`Comment on ${x.label}`} placeholder="What should the lecturer change here?"
                        value={comments[x.key] ?? ''} onChange={(e) => setComments((c) => ({ ...c, [x.key]: e.target.value }))} />
                    )}
                  </div>
                ))}
              </dl>
            </Card>
          ))}
          <Card className="p-5">
            <h2 className="mb-2 font-semibold">7. Agreements</h2>
            <ul className="space-y-1 text-sm">
              <li>{a.acceptTerms ? '✓' : '✗'} Instructor terms incl. 30% commission</li>
              <li>{a.acceptPrivacy ? '✓' : '✗'} Privacy (public fields published; deleted after 4 weeks if not approved)</li>
              <li>{a.confirmTrue ? '✓' : '✗'} Information is true, work is their own</li>
            </ul>
          </Card>
        </>
      )}

      {d.history.length > 0 && (
        <Card className="p-5">
          <h2 className="mb-2 font-semibold">History</h2>
          <ol className="space-y-1 text-sm">
            {d.history.map((h, i) => <li key={i}><span className="text-muted-foreground">{formatDate(h.at)}</span> · {ACTIONS[h.action] ?? h.action}{h.by ? ` by ${h.by}` : ''}{h.note ? `: ${h.note}` : ''}</li>)}
          </ol>
        </Card>
      )}

      {pending && (
        <div className="sticky bottom-0 -mx-1 flex flex-wrap items-center justify-end gap-2 border-t bg-background/95 px-1 py-3 backdrop-blur">
          <span className="mr-auto text-sm text-muted-foreground">{filled.length ? `${filled.length} comment${filled.length === 1 ? '' : 's'}` : 'No comments yet'}</span>
          <Button variant="outline" className="text-destructive" onClick={() => setDialog('reject')}>Reject</Button>
          <Button variant="outline" disabled={!filled.length} onClick={() => setDialog('send')}>Send back</Button>
          <Button onClick={() => setDialog('approve')}>Approve</Button>
        </div>
      )}

      <Dialog open={dialog !== null} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent>
          <DialogTitle>{dialog === 'approve' ? 'Approve this lecturer' : dialog === 'send' ? 'Send back for changes' : 'Reject the application'}</DialogTitle>
          <DialogDescription>
            {dialog === 'approve' && 'The public fields are published as their portfolio and Studio opens for them. They get a notification.'}
            {dialog === 'send' && `The lecturer sees your ${filled.length} comment${filled.length === 1 ? '' : 's'} at the fields and can submit again.`}
            {dialog === 'reject' && 'The lecturer sees the reason. They can apply again later; the application is deleted after 4 weeks.'}
          </DialogDescription>
          {dialog === 'send' && <ul className="list-inside list-disc text-sm">{filled.map(([k, v]) => <li key={k}><strong>{fieldLabel(k)}:</strong> {v}</li>)}</ul>}
          <div className="space-y-2">
            <Label htmlFor="decision-text">{dialog === 'reject' ? 'Reason *' : dialog === 'send' ? 'Overall note (optional)' : 'Note (optional, kept in the history)'}</Label>
            <Textarea id="decision-text" rows={3} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDialog(null)}>Cancel</Button>
            <Button disabled={busy || (dialog === 'reject' && text.trim().length < 3)} variant={dialog === 'reject' ? 'destructive' : 'default'} onClick={() => void decide()}>
              {dialog === 'approve' ? 'Approve' : dialog === 'send' ? 'Send back' : 'Reject'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** After approval: the published portfolio, and the editor the team uses for change requests. */
function ApprovedView({ d, onSaved }: { d: AdminApplicationDetail; onSaved: (d: AdminApplicationDetail) => void }) {
  const p = d.portfolio!;
  const [editing, setEditing] = useState(false);
  const link = (label: string) => p.links.find((l) => l.label === label)?.url ?? '';
  const [form, setForm] = useState({
    displayName: p.name, headline: p.headline, bio: p.bio, expertise: p.expertise.join(', '), currentRole: p.currentRole,
    degree: p.degree, institution: p.institution, certifications: p.certifications.join('\n'), website: link('Website'), linkedin: link('LinkedIn'),
  });
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      const body: Partial<ApplicationDraft> & { certifications?: string } = {
        displayName: form.displayName.trim(),
        headline: form.headline.trim(),
        bio: form.bio.trim(),
        expertise: [...new Set(form.expertise.split(',').map((x) => x.trim()).filter(Boolean))],
        currentRole: form.currentRole.trim(),
        degree: form.degree.trim(),
        institution: form.institution.trim(),
        certifications: form.certifications.trim(),
        website: form.website.trim(),
        linkedin: form.linkedin.trim(),
      };
      onSaved(await clientApi<AdminApplicationDetail>(`/admin/applications/${d.user.id}/portfolio`, { method: 'PATCH', json: body }));
      setEditing(false);
      toast.success('Portfolio updated');
    } catch (e) {
      toast.error(e instanceof ClientApiError ? e.message : 'Failed. Try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card className="space-y-5 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">Published {p.publishedAt ? formatDate(p.publishedAt) : ''}. Lecturers ask for changes through Support (category "Portfolio change"); you apply them here.</p>
        <div className="flex gap-2">
          <Button asChild variant="outline" size="sm"><Link href="/admin/support?status=OPEN&category=PORTFOLIO_CHANGE">Change requests</Link></Button>
          <Button size="sm" variant={editing ? 'outline' : 'default'} onClick={() => setEditing((e) => !e)}>{editing ? 'Cancel' : 'Edit portfolio'}</Button>
        </div>
      </div>
      {editing ? (
        <div className="space-y-4">
          {([
            ['displayName', 'Display name'], ['headline', 'Headline'], ['currentRole', 'Current role'], ['expertise', 'Expertise (comma separated)'],
            ['degree', 'Highest degree or training'], ['institution', 'Institution'], ['website', 'Website (https://…)'], ['linkedin', 'LinkedIn (https://…)'],
          ] as const).map(([k, label]) => (
            <div key={k} className="space-y-1"><Label htmlFor={`pe-${k}`}>{label}</Label><Input id={`pe-${k}`} value={form[k]} onChange={(e) => setForm((f) => ({ ...f, [k]: e.target.value }))} /></div>
          ))}
          <div className="space-y-1"><Label htmlFor="pe-bio">Bio</Label><Textarea id="pe-bio" rows={6} value={form.bio} onChange={(e) => setForm((f) => ({ ...f, bio: e.target.value }))} /></div>
          <div className="space-y-1"><Label htmlFor="pe-cert">Certifications (one per line)</Label><Textarea id="pe-cert" rows={3} value={form.certifications} onChange={(e) => setForm((f) => ({ ...f, certifications: e.target.value }))} /></div>
          <div className="flex justify-end"><Button disabled={busy || !form.displayName.trim() || !form.headline.trim() || !form.bio.trim()} onClick={() => void save()}>Save changes</Button></div>
        </div>
      ) : (
        <PortfolioView p={p} />
      )}
    </Card>
  );
}

function FileList({ files }: { files: ApplicationFileDto[] }) {
  if (!files.length) return <>—</>;
  return (
    <ul className="space-y-1">
      {files.map((f) => (
        <li key={f.id}>
          {f.kind === 'PHOTO' ? <img src={href(f)} alt="Profile photo" className="h-24 w-24 rounded-md object-cover" /> : <a className="text-primary hover:underline" href={href(f)} target="_blank" rel="noopener noreferrer">{f.name}</a>}
        </li>
      ))}
    </ul>
  );
}

function Links({ urls }: { urls: string[] }) {
  if (!urls.length) return <>—</>;
  return <ul>{urls.map((u) => <li key={u}><a className="text-primary hover:underline" href={u} target="_blank" rel="noopener noreferrer nofollow">{u}</a></li>)}</ul>;
}

function Note({ tone, children }: { tone: 'amber' | 'rose'; children: React.ReactNode }) {
  return <div role="status" className={cn('rounded-lg border p-4 text-sm', tone === 'amber' ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200' : 'border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-200')}>{children}</div>;
}
