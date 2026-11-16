'use client';
import { CheckCircle2, Loader2, RotateCcw, XCircle } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import type { LessonDto, QuizResultDto } from '@edu/shared';
import { Button } from '@/components/ui/button';
import { useT } from '@/components/i18n-provider';
import { ClientApiError, clientApi } from '@/lib/client-api';
import { cn } from '@/lib/utils';

export function QuizView({ quiz, title, canSubmit, onResult }: { quiz: NonNullable<LessonDto['quiz']>; title: string; canSubmit: boolean; onResult: (r: QuizResultDto) => void }) {
  const t = useT();
  const [answers, setAnswers] = useState<Record<string, string[]>>({});
  const [result, setResult] = useState<QuizResultDto | null>(null);
  const [busy, setBusy] = useState(false);
  const answered = quiz.questions.every((q) => (answers[q.id]?.length ?? 0) > 0);

  const toggle = (qid: string, oid: string, multi: boolean) => {
    if (result) return;
    setAnswers((a) => {
      const cur = a[qid] ?? [];
      return { ...a, [qid]: multi ? (cur.includes(oid) ? cur.filter((x) => x !== oid) : [...cur, oid]) : [oid] };
    });
  };

  // `busy` disables the button only after React re-renders; a double click is faster than that.
  const sending = useRef(false);

  const submit = async () => {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    try {
      const r = await clientApi<QuizResultDto>(`/quizzes/${quiz.id}/attempts`, { method: 'POST', json: { answers } });
      setResult(r);
      onResult(r);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) {
      toast.error(t(`errors.${e instanceof ClientApiError ? e.code : 'INTERNAL_ERROR'}`));
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  const graded = new Map(result?.questions.map((q) => [q.id, q]));

  return (
    <div className="space-y-6">
      <div className="rounded-xl border bg-card p-6 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-wide text-primary">{t('player.quizTitle')}</p>
        <h1 className="mt-1 text-2xl font-bold">{title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t('player.quizIntro', { count: quiz.questions.length, score: quiz.passingScore })}</p>
        {quiz.bestAttempt && !result && <p className="mt-2 text-sm">{t('player.bestScore', { score: quiz.bestAttempt.score })} {quiz.bestAttempt.passed && <span className="font-medium text-success">· {t('player.passed')}</span>}</p>}
        {result && (
          <div role="status" className={cn('mt-5 flex flex-wrap items-center gap-4 rounded-lg p-4', result.passed ? 'bg-emerald-50 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100' : 'bg-rose-50 text-rose-900 dark:bg-rose-950 dark:text-rose-100')}>
            {result.passed ? <CheckCircle2 className="h-10 w-10" /> : <XCircle className="h-10 w-10" />}
            <div className="flex-1">
              <p className="text-sm">{t('player.yourScore')}</p>
              <p className="text-3xl font-bold tabular-nums">{result.score}%</p>
              <p className="text-sm font-medium">{result.passed ? t('player.passed') : t('player.notPassed')}</p>
            </div>
            <Button variant="outline" onClick={() => { setResult(null); setAnswers({}); }}><RotateCcw className="h-4 w-4" /> {t('player.retake')}</Button>
          </div>
        )}
      </div>

      {quiz.questions.map((q, i) => {
        const g = graded.get(q.id);
        const multi = q.type === 'MULTIPLE_CHOICE';
        return (
          <fieldset key={q.id} className="rounded-xl border bg-card p-6 shadow-sm">
            <legend className="sr-only">{q.prompt}</legend>
            <div className="flex items-start gap-3">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-semibold text-accent-foreground">{i + 1}</span>
              <div className="flex-1">
                <p className="font-medium">{q.prompt}</p>
                {multi && <p className="text-xs text-muted-foreground">{t('player.selectAll')}</p>}
              </div>
              {g && (g.correct ? <span className="flex items-center gap-1 text-sm font-medium text-success"><CheckCircle2 className="h-4 w-4" /> {t('player.correct')}</span> : <span className="flex items-center gap-1 text-sm font-medium text-destructive"><XCircle className="h-4 w-4" /> {t('player.incorrect')}</span>)}
            </div>
            <div className="mt-4 space-y-2 pl-10">
              {q.options.map((o) => {
                const selected = (answers[q.id] ?? []).includes(o.id) || g?.selectedOptionIds.includes(o.id);
                const isCorrect = g?.correctOptionIds.includes(o.id);
                return (
                  <button
                    key={o.id}
                    type="button"
                    role={multi ? 'checkbox' : 'radio'}
                    aria-checked={!!selected}
                    disabled={!!result}
                    onClick={() => toggle(q.id, o.id, multi)}
                    className={cn(
                      'flex w-full items-center gap-3 rounded-lg border px-4 py-3 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      !g && selected && 'border-primary bg-accent/60',
                      !g && !selected && 'hover:bg-secondary',
                      g && isCorrect && 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950',
                      g && selected && !isCorrect && 'border-rose-400 bg-rose-50 dark:bg-rose-950',
                    )}
                  >
                    <span className={cn('flex h-5 w-5 shrink-0 items-center justify-center border', multi ? 'rounded' : 'rounded-full', selected && 'border-primary bg-primary text-primary-foreground')}>
                      {selected && <span className={cn('bg-current', multi ? 'h-2.5 w-2.5 rounded-sm' : 'h-2 w-2 rounded-full')} />}
                    </span>
                    {o.text}
                  </button>
                );
              })}
              {g?.explanation && <p className="rounded-md bg-secondary px-3 py-2 text-sm text-muted-foreground">{g.explanation}</p>}
            </div>
          </fieldset>
        );
      })}

      {!result && canSubmit && (
        <Button size="lg" onClick={submit} disabled={!answered || busy}>{busy && <Loader2 className="h-4 w-4 animate-spin" />} {t('player.submitQuiz')}</Button>
      )}
    </div>
  );
}
