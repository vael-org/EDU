'use client';
import { Star } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useT } from '@/components/i18n-provider';
import { ClientApiError, clientApi } from '@/lib/client-api';
import { cn } from '@/lib/utils';

export function ReviewForm({ courseId, initial }: { courseId: string; initial: { rating: number; body: string | null } | null }) {
  const t = useT();
  const router = useRouter();
  const [rating, setRating] = useState(initial?.rating ?? 0);
  const [hover, setHover] = useState(0);
  const [body, setBody] = useState(initial?.body ?? '');
  const [busy, setBusy] = useState(false);

  return (
    <form
      className="space-y-3 rounded-xl border bg-card p-5"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!rating) return;
        setBusy(true);
        try {
          await clientApi(`/courses/${courseId}/review`, { method: 'PUT', json: { rating, body: body.trim() || undefined } });
          toast.success(t('course.reviewSaved'));
          router.refresh();
        } catch (err) {
          toast.error(t(`errors.${err instanceof ClientApiError ? err.code : 'INTERNAL_ERROR'}`));
        } finally {
          setBusy(false);
        }
      }}
    >
      <p className="font-semibold">{initial ? t('course.yourReview') : t('course.writeReview')}</p>
      <div className="flex gap-1" role="radiogroup" aria-label={t('course.writeReview')} onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((i) => (
          <button
            key={i}
            type="button"
            role="radio"
            aria-checked={rating === i}
            aria-label={`${i} / 5`}
            onMouseEnter={() => setHover(i)}
            onClick={() => setRating(i)}
            className="rounded p-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Star className={cn('h-7 w-7 transition-colors', (hover || rating) >= i ? 'fill-amber-400 text-amber-400' : 'text-muted-foreground/40')} />
          </button>
        ))}
      </div>
      <Textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder={t('course.reviewPlaceholder')} maxLength={3000} />
      <Button type="submit" disabled={!rating || busy}>{t('course.submitReview')}</Button>
    </form>
  );
}
