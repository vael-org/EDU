'use client';
import { Ban, Check, Clock, EyeOff } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { ClientApiError, clientApi } from '@/lib/client-api';

type Action = 'DISMISS' | 'HIDE_CONTENT' | 'SUSPEND_USER' | 'BAN_USER';

const COPY: Record<Action, { title: string; body: string; button: string }> = {
  DISMISS: { title: 'Dismiss report', body: 'No rule was broken. The reporter is told no action was needed.', button: 'Dismiss' },
  HIDE_CONTENT: { title: 'Remove content', body: '', button: 'Remove content' },
  SUSPEND_USER: { title: 'Suspend account', body: 'The account is signed out everywhere and cannot sign in until the suspension ends.', button: 'Suspend' },
  BAN_USER: { title: 'Ban account', body: 'The account is signed out everywhere and cannot sign in again. A banned instructor’s courses leave the catalog; learners who paid keep access.', button: 'Ban account' },
};

const HIDE_BODY: Record<string, string> = {
  LESSON: 'The whole course is unpublished and the instructor is told why. Learners who paid keep access.',
  COURSE: 'The course is unpublished and the instructor is told why. Learners who paid keep access.',
  MESSAGE: 'The message is replaced with “removed by EDU moderators”.',
};

export function ResolveActions({ id, canHide, canPunish, targetType }: { id: string; canHide: boolean; canPunish: boolean; targetType: string }) {
  const router = useRouter();
  const [action, setAction] = useState<Action | null>(null);
  const [note, setNote] = useState('');
  const [days, setDays] = useState(7);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!action) return;
    setBusy(true);
    try {
      const res = await clientApi<{ closed: number }>(`/admin/reports/${id}/resolve`, { method: 'POST', json: { action, note, ...(action === 'SUSPEND_USER' && { suspendDays: days }) } });
      toast.success(`${COPY[action].button} — ${res.closed} report${res.closed === 1 ? '' : 's'} closed`);
      setAction(null);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof ClientApiError ? e.message : 'Failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-wrap gap-2 border-t pt-4">
      <Button size="sm" variant="outline" onClick={() => setAction('DISMISS')}><Check className="h-4 w-4" /> Dismiss</Button>
      {canHide && <Button size="sm" variant="outline" onClick={() => setAction('HIDE_CONTENT')}><EyeOff className="h-4 w-4" /> Remove content</Button>}
      {canPunish && <Button size="sm" variant="outline" onClick={() => setAction('SUSPEND_USER')}><Clock className="h-4 w-4" /> Suspend</Button>}
      {canPunish && <Button size="sm" variant="destructive" onClick={() => setAction('BAN_USER')}><Ban className="h-4 w-4" /> Ban</Button>}

      <Dialog open={!!action} onOpenChange={(o) => !o && setAction(null)}>
        <DialogContent>
          {action && (
            <>
              <DialogTitle>{COPY[action].title}</DialogTitle>
              <DialogDescription>{action === 'HIDE_CONTENT' ? (HIDE_BODY[targetType] ?? 'The content is hidden from everyone.') : COPY[action].body}</DialogDescription>
              {action === 'SUSPEND_USER' && (
                <div className="flex items-center gap-2"><Label htmlFor="days">Days</Label><Input id="days" type="number" min={1} max={365} value={days} onChange={(e) => setDays(Number(e.target.value))} className="w-24" /></div>
              )}
              <div className="space-y-2">
                <Label htmlFor="note">Note (saved in the audit log{action !== 'DISMISS' ? ', shown to the person affected' : ''})</Label>
                <Textarea id="note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Video copies another instructor’s paid course" />
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="ghost" onClick={() => setAction(null)}>Cancel</Button>
                <Button variant={action === 'DISMISS' ? 'default' : 'destructive'} disabled={busy || note.trim().length < 3} onClick={submit}>{COPY[action].button}</Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
