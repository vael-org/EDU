'use client';
import { MessageSquare } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import type { QuestionDto } from '@edu/shared';
import { ReportButton } from '@/components/report-button';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useT } from '@/components/i18n-provider';
import { ClientApiError, clientApi } from '@/lib/client-api';
import { formatDate } from '@/lib/format';

export function QaPanel({ lessonId }: { lessonId: string }) {
  const t = useT();
  const [items, setItems] = useState<QuestionDto[] | null>(null);
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    void clientApi<QuestionDto[]>(`/lessons/${lessonId}/questions`).then(setItems).catch(() => setItems([]));
  }, [lessonId]);

  const fail = (e: unknown) => toast.error(t(`errors.${e instanceof ClientApiError ? e.code : 'INTERNAL_ERROR'}`));

  return (
    <div className="space-y-6">
      {asking ? (
        <form
          className="space-y-3 rounded-xl border p-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            try {
              setItems(await clientApi<QuestionDto[]>(`/lessons/${lessonId}/questions`, { method: 'POST', json: { title: f.get('title'), body: f.get('body') } }));
              setAsking(false);
            } catch (err) {
              fail(err);
            }
          }}
        >
          <Input name="title" required minLength={3} maxLength={200} placeholder={t('player.questionTitle')} aria-label={t('player.questionTitle')} />
          <Textarea name="body" required minLength={3} placeholder={t('player.questionBody')} aria-label={t('player.questionBody')} />
          <div className="flex gap-2"><Button type="submit">{t('player.post')}</Button><Button type="button" variant="ghost" onClick={() => setAsking(false)}>{t('common.cancel')}</Button></div>
        </form>
      ) : (
        <Button variant="outline" onClick={() => setAsking(true)}><MessageSquare className="h-4 w-4" /> {t('player.ask')}</Button>
      )}

      {items === null ? (
        <p className="text-sm text-muted-foreground">{t('common.loading')}</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('player.noQuestions')}</p>
      ) : (
        <ul className="space-y-5">
          {items.map((q) => (
            <li key={q.id} className="rounded-xl border p-5">
              <div className="flex gap-3">
                <Avatar name={q.user.name} src={q.user.avatarUrl} />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{q.title}</p>
                  <p className="text-xs text-muted-foreground">{q.user.name} · {formatDate(q.createdAt)}</p>
                  <p className="mt-2 text-sm">{q.body}</p>
                </div>
                <ReportButton targetType="LESSON_QUESTION" targetId={q.id} iconOnly className="h-8 w-8 shrink-0" />
              </div>
              {q.answers.length > 0 && (
                <ul className="mt-4 space-y-3 border-l-2 pl-5 sm:ml-12">
                  {q.answers.map((a) => (
                    <li key={a.id} className="flex gap-3">
                      <Avatar name={a.user.name} src={a.user.avatarUrl} className="h-8 w-8" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium">{a.user.name} {a.isInstructor && <Badge className="ml-1 align-middle text-[10px]">{t('player.instructorBadge')}</Badge>}</p>
                        <p className="text-sm">{a.body}</p>
                      </div>
                      <ReportButton targetType="LESSON_ANSWER" targetId={a.id} iconOnly className="h-7 w-7 shrink-0" />
                    </li>
                  ))}
                </ul>
              )}
              <form
                className="mt-4 flex gap-2 sm:ml-12"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const form = e.currentTarget;
                  const body = String(new FormData(form).get('body') ?? '').trim();
                  if (!body) return;
                  try {
                    setItems(await clientApi<QuestionDto[]>(`/questions/${q.id}/answers`, { method: 'POST', json: { body } }));
                    form.reset();
                  } catch (err) {
                    fail(err);
                  }
                }}
              >
                <Input name="body" placeholder={t('player.reply')} aria-label={t('player.reply')} />
                <Button type="submit" variant="secondary">{t('player.send')}</Button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
