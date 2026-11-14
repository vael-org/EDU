'use client';
import { Check, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { ClientApiError, clientApi } from '@/lib/client-api';

export function ModerationActions({ id, status }: { id: string; status: string }) {
  const router = useRouter();
  const [dialog, setDialog] = useState<'reject' | 'unpublish' | null>(null);
  const [reason, setReason] = useState('');
  const call = async (action: string, json?: unknown) => {
    try {
      await clientApi(`/admin/courses/${id}/${action}`, { method: 'POST', json });
      toast.success(action === 'approve' ? 'Course published' : action === 'reject' ? 'Changes requested' : 'Course unpublished');
      setDialog(null);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof ClientApiError ? e.message : 'Failed');
    }
  };
  return (
    <>
      {status === 'PENDING_REVIEW' && (
        <>
          <Button size="sm" onClick={() => call('approve')}><Check className="h-4 w-4" /> Approve</Button>
          <Button size="sm" variant="outline" onClick={() => setDialog('reject')}><X className="h-4 w-4" /> Reject</Button>
        </>
      )}
      {status === 'PUBLISHED' && <Button size="sm" variant="outline" onClick={() => setDialog('unpublish')}>Unpublish</Button>}
      <Dialog open={!!dialog} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent>
          <DialogTitle>{dialog === 'reject' ? 'Request changes' : 'Unpublish course'}</DialogTitle>
          <DialogDescription>The instructor sees this reason and is notified.</DialogDescription>
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Audio in section 2 is too quiet; add captions to lesson 3." />
          <div className="flex justify-end gap-2"><Button variant="ghost" onClick={() => setDialog(null)}>Cancel</Button><Button variant="destructive" disabled={reason.trim().length < 3} onClick={() => call(dialog!, { reason })}>Confirm</Button></div>
        </DialogContent>
      </Dialog>
    </>
  );
}
