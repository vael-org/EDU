'use client';
import { Loader2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { SUPPORT_CATEGORY_LABELS, type SupportThreadDto, fieldLabel } from '@edu/shared';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { ClientApiError, clientApi } from '@/lib/client-api';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';

const POLL_MS = 8000;

/** One support conversation. Lecturer side: base "/support"; team side: base "/admin/support" (reply as EDU Support, resolve). */
export function SupportThread({ initial, team }: { initial: SupportThreadDto; team: boolean }) {
  const base = team ? '/admin/support' : '/support';
  const [thread, setThread] = useState(initial);
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [note, setNote] = useState('');
  const end = useRef<HTMLDivElement>(null);
  const t = thread.ticket;

  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      clientApi<SupportThreadDto>(`${base}/${t.id}`).then(setThread).catch(() => undefined);
    }, POLL_MS);
    return () => clearInterval(id);
  }, [base, t.id]);
  useEffect(() => {
    // Block body on purpose: newer browsers return a Promise from scrollIntoView, which React would take for a cleanup.
    end.current?.scrollIntoView({ block: 'end' });
  }, [thread.messages.length]);

  const send = async () => {
    if (!body.trim() || busy) return;
    setBusy(true);
    try {
      setThread(await clientApi<SupportThreadDto>(`${base}/${t.id}/messages`, { method: 'POST', json: { body } }));
      setBody('');
    } catch (e) {
      toast.error(e instanceof ClientApiError ? e.message : 'Could not send. Try again.');
    } finally {
      setBusy(false);
    }
  };
  const resolve = async () => {
    setBusy(true);
    try {
      await clientApi(`${base}/${t.id}/resolve`, { method: 'POST', json: { note } });
      setThread(await clientApi<SupportThreadDto>(`${base}/${t.id}`));
      setResolving(false);
      setNote('');
      toast.success('Resolved; the lecturer is notified');
    } catch (e) {
      toast.error(e instanceof ClientApiError ? e.message : 'Could not resolve. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t.subject}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <StatusBadge status={t.status} /> {SUPPORT_CATEGORY_LABELS[t.category]}
            {t.field && <> · field: {fieldLabel(t.field)}</>}
            {t.course && <> · {t.course.title}</>}
            {t.instructor && <> · {t.instructor.name}{t.instructor.email ? ` (${t.instructor.email})` : ''}</>}
          </p>
        </div>
        {team && t.status !== 'RESOLVED' && <Button variant="outline" onClick={() => setResolving(true)}>Mark resolved</Button>}
      </div>

      {t.status === 'RESOLVED' && (
        <div role="status" className="rounded-md border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
          Resolved {t.resolvedAt ? formatDate(t.resolvedAt) : ''}: {t.resolutionNote}
          {!team && <span className="block text-xs opacity-80">Write again below if it isn't solved; the request opens again.</span>}
        </div>
      )}

      <Card className="space-y-3 p-4">
        <ol className="space-y-3" aria-live="polite">
          {thread.messages.map((m) => {
            const mine = m.fromTeam === team;
            return (
              <li key={m.id} className={cn('flex', mine ? 'justify-end' : 'justify-start')}>
                <div className={cn('max-w-[85%] rounded-lg px-3 py-2 text-sm', mine ? 'bg-primary text-primary-foreground' : 'bg-secondary')}>
                  <p className="mb-0.5 text-xs font-semibold opacity-80">{m.senderName} · {new Date(m.createdAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</p>
                  <p className="whitespace-pre-line break-words">{m.body}</p>
                </div>
              </li>
            );
          })}
        </ol>
        <div ref={end} />
      </Card>

      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <Label htmlFor="reply">{team ? 'Reply as EDU Support' : 'Your message'}</Label>
        <Textarea id="reply" rows={3} maxLength={4000} value={body} onChange={(e) => setBody(e.target.value)} />
        <div className="flex items-center justify-between">
          <span className="text-xs text-muted-foreground">{body.length}/4000 · new messages appear within a few seconds</span>
          <Button type="submit" disabled={busy || !body.trim()}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}Send</Button>
        </div>
      </form>

      <Dialog open={resolving} onOpenChange={setResolving}>
        <DialogContent>
          <DialogTitle>Mark resolved</DialogTitle>
          <DialogDescription>The lecturer sees this note. If they write again, the request opens again.</DialogDescription>
          <div className="space-y-2">
            <Label htmlFor="note">Note *</Label>
            <Textarea id="note" rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setResolving(false)}>Cancel</Button>
            <Button disabled={busy || note.trim().length < 3} onClick={() => void resolve()}>Resolve</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
