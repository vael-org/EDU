'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { SUPPORT_CATEGORY_LABELS, type SupportCategory, type SupportTicketDto } from '@edu/shared';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { ClientApiError, clientApi } from '@/lib/client-api';

const CATEGORIES: SupportCategory[] = ['PAYOUT', 'COURSE_REVIEW', 'ACCOUNT', 'LEARNER_ISSUE', 'COMPLAINT', 'OTHER'];

export function NewRequest({ courses }: { courses: { id: string; title: string }[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ category: 'OTHER' as SupportCategory, subject: '', body: '', courseId: '' });
  const ok = form.subject.trim().length >= 3 && form.body.trim().length >= 1;
  const send = async () => {
    setBusy(true);
    try {
      const t = await clientApi<SupportTicketDto>('/support', { method: 'POST', json: { category: form.category, subject: form.subject.trim(), body: form.body.trim(), ...(form.courseId && { courseId: form.courseId }) } });
      router.push(`/studio/support/${t.id}`);
    } catch (e) {
      toast.error(e instanceof ClientApiError ? e.message : 'Could not send. Try again.');
      setBusy(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button onClick={() => setOpen(true)}>New request</Button>
      <DialogContent>
        <DialogTitle>New support request</DialogTitle>
        <DialogDescription>The EDU team replies here. A complaint is a request in the "Complaint" category.</DialogDescription>
        <div className="space-y-4">
          <div className="space-y-1">
            <Label htmlFor="sr-cat">Category</Label>
            <Select id="sr-cat" value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value as SupportCategory }))}>
              {CATEGORIES.map((c) => <option key={c} value={c}>{SUPPORT_CATEGORY_LABELS[c]}</option>)}
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="sr-course">Which course is it about? (optional)</Label>
            <Select id="sr-course" value={form.courseId} onChange={(e) => setForm((f) => ({ ...f, courseId: e.target.value }))}>
              <option value="">No specific course</option>
              {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="sr-subject">Subject *</Label>
            <Input id="sr-subject" maxLength={120} value={form.subject} onChange={(e) => setForm((f) => ({ ...f, subject: e.target.value }))} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="sr-body">Message *</Label>
            <Textarea id="sr-body" rows={5} maxLength={4000} value={form.body} onChange={(e) => setForm((f) => ({ ...f, body: e.target.value }))} />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button disabled={!ok || busy} onClick={() => void send()}>Send</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
