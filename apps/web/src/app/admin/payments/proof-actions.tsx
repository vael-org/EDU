'use client';
import { Check, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ClientApiError, clientApi } from '@/lib/client-api';

export function ProofActions({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const act = async (approve: boolean) => {
    const note = approve ? undefined : prompt('Reason shown to the learner', 'Transfer not found in our bank statement') ?? undefined;
    if (!approve && note === undefined) return;
    setBusy(true);
    try {
      await clientApi(`/admin/payment-proofs/${id}/${approve ? 'approve' : 'reject'}`, { method: 'POST', json: { note } });
      toast.success(approve ? 'Approved — the learner is now enrolled' : 'Rejected');
      router.refresh();
    } catch (e) {
      toast.error(e instanceof ClientApiError ? e.message : 'Failed');
      setBusy(false);
    }
  };
  return (
    <div className="flex gap-2 pt-1">
      <Button size="sm" onClick={() => act(true)} disabled={busy}><Check className="h-4 w-4" /> Approve & enroll</Button>
      <Button size="sm" variant="outline" onClick={() => act(false)} disabled={busy}><X className="h-4 w-4" /> Reject</Button>
    </div>
  );
}
