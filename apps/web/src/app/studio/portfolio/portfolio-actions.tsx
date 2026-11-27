'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { APPLICATION_FIELDS, type ApplicationFieldKey, PORTFOLIO_EDITABLE_FIELDS } from '@edu/shared';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { ClientApiError, clientApi } from '@/lib/client-api';

/** Only fields the team can edit; a new photo or category is a normal support request. */
const PUBLIC_FIELDS = APPLICATION_FIELDS.filter((x) => (PORTFOLIO_EDITABLE_FIELDS as readonly string[]).includes(x.key));

/** A portfolio change request is a support request in the PORTFOLIO_CHANGE category, naming one field. */
export function ChangeRequestForm() {
  const router = useRouter();
  const [field, setField] = useState<ApplicationFieldKey>('headline');
  const [text, setText] = useState('');
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const send = async () => {
    if (!text.trim()) return setError(true);
    setBusy(true);
    try {
      const label = PUBLIC_FIELDS.find((x) => x.key === field)?.label ?? field;
      await clientApi('/support', { method: 'POST', json: { category: 'PORTFOLIO_CHANGE', field, subject: `Change my ${label.toLowerCase()}`, body: text.trim() } });
      setText('');
      toast.success('Request sent to EDU Support');
      router.refresh();
    } catch (e) {
      toast.error(e instanceof ClientApiError ? e.message : 'Could not send. Try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <form
      className="mt-4 space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
    >
      <div className="space-y-1">
        <Label htmlFor="cr-field">Field</Label>
        <Select id="cr-field" value={field} onChange={(e) => setField(e.target.value as ApplicationFieldKey)}>
          {PUBLIC_FIELDS.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
        </Select>
      </div>
      <div className="space-y-1">
        <Label htmlFor="cr-text">New text or what to change</Label>
        <Textarea id="cr-text" rows={3} maxLength={4000} value={text} aria-invalid={error} onChange={(e) => { setText(e.target.value); setError(false); }} />
        {error && <p role="alert" className="text-sm text-destructive">Please describe the change.</p>}
      </div>
      <div className="flex justify-end"><Button type="submit" disabled={busy}>Send request</Button></div>
    </form>
  );
}

export function CopyLink({ path }: { path: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      variant="outline"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(`${window.location.origin}${path}`);
          setCopied(true);
        } catch {
          toast.error('Could not copy; open the public page and copy its address.');
        }
      }}
    >
      {copied ? 'Link copied' : 'Copy portfolio link'}
    </Button>
  );
}
