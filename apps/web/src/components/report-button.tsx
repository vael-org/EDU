'use client';
import { Flag, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import type { ReportReason, ReportTarget } from '@edu/shared';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { ClientApiError, clientApi } from '@/lib/client-api';
import { cn } from '@/lib/utils';
import { useT } from './i18n-provider';

const REASONS: ReportReason[] = ['INAPPROPRIATE', 'COPYRIGHT', 'HARASSMENT', 'SPAM', 'MISLEADING', 'OTHER'];

/** Report anything (lesson, review, Q&A post, message, user) to the admin team. */
export function ReportButton({ targetType, targetId, label, variant = 'ghost', size = 'sm', iconOnly, className }: {
  targetType: ReportTarget;
  targetId: string;
  label?: string;
  variant?: 'ghost' | 'outline' | 'link';
  size?: 'sm' | 'icon' | 'default';
  iconOnly?: boolean;
  className?: string;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const text = label ?? t('report.button');

  const submit = async () => {
    if (!reason) return;
    setBusy(true);
    try {
      await clientApi('/reports', { method: 'POST', json: { targetType, targetId, reason, details: details.trim() || undefined } });
      toast.success(t('report.thanks'));
      setOpen(false);
      setReason(null);
      setDetails('');
    } catch (e) {
      toast.error(t(`errors.${e instanceof ClientApiError ? e.code : 'INTERNAL_ERROR'}`));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant={variant} size={iconOnly ? 'icon' : size} className={cn('text-muted-foreground', className)} aria-label={text} title={text}>
          <Flag className="h-4 w-4" />
          {!iconOnly && <span>{text}</span>}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>{t('report.title')}</DialogTitle>
        <DialogDescription>{t('report.lead')}</DialogDescription>
        <fieldset className="space-y-2">
          <legend className="mb-2 text-sm font-medium">{t('report.reason')}</legend>
          {REASONS.map((r) => (
            <button key={r} type="button" role="radio" aria-checked={reason === r} onClick={() => setReason(r)}
              className={cn('flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', reason === r ? 'border-primary bg-accent/60' : 'hover:bg-secondary')}>
              <span className={cn('flex h-4 w-4 shrink-0 items-center justify-center rounded-full border', reason === r && 'border-primary')}>{reason === r && <span className="h-2 w-2 rounded-full bg-primary" />}</span>
              {t(`report.${r}`)}
            </button>
          ))}
        </fieldset>
        <div className="space-y-2">
          <Label htmlFor={`rd-${targetId}`}>{t('report.details')}</Label>
          <Textarea id={`rd-${targetId}`} value={details} onChange={(e) => setDetails(e.target.value)} placeholder={t('report.detailsHint')} maxLength={2000} />
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setOpen(false)}>{t('common.cancel')}</Button>
          <Button variant="destructive" onClick={submit} disabled={!reason || busy || (reason === 'OTHER' && details.trim().length < 10)}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />} {t('report.submit')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
