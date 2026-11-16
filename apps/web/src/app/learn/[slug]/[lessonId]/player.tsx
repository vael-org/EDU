'use client';
import { ArrowLeft, Award, CheckCircle2, ChevronLeft, ChevronRight, Circle, FileText, HelpCircle, Lock, PlayCircle, Video, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import Markdown from 'react-markdown';
import { toast } from 'sonner';
import type { CompletionDto, CurriculumDto, LessonDto } from '@edu/shared';
import { Logo } from '@/components/logo';
import { MessageButton } from '@/components/message-instructor-button';
import { ReportButton } from '@/components/report-button';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useT } from '@/components/i18n-provider';
import { VideoPlayer } from '@/components/video-player';
import { ClientApiError, clientApi } from '@/lib/client-api';
import { formatDuration } from '@/lib/format';
import { cn } from '@/lib/utils';
import { QaPanel } from './qa-panel';
import { QuizView } from './quiz-view';

const ICON: Record<string, LucideIcon> = { VIDEO: Video, ARTICLE: FileText, QUIZ: HelpCircle };

export function Player({ curriculum, lesson, watermark }: { curriculum: CurriculumDto; lesson: LessonDto; watermark: string }) {
  const t = useT();
  const router = useRouter();
  const [done, setDone] = useState<Set<string>>(() => new Set(curriculum.sections.flatMap((s) => s.lessons.filter((l) => l.completed).map((l) => l.id))));
  const [percent, setPercent] = useState(curriculum.progressPercent);
  const [certificate, setCertificate] = useState<string | null>(null);
  const enrolled = curriculum.access === 'enrolled';
  const base = `/learn/${curriculum.course.slug}`;

  const applyCompletion = (lessonId: string, c: CompletionDto | null) => {
    // Only a real completion result ticks the lesson; anything else means "not completed".
    if (!c || typeof c.progressPercent !== 'number') return;
    setDone((s) => new Set(s).add(lessonId));
    setPercent(c.progressPercent);
    if (c.courseCompleted && c.certificateSerial && !curriculum.certificateSerial) setCertificate(c.certificateSerial);
    // Next.js keeps visited and prefetched lesson pages for a while; drop them so going back shows the new state.
    router.refresh();
  };

  const markIncomplete = async () => {
    try {
      const c = await clientApi<CompletionDto>(`/lessons/${lesson.id}/complete`, { method: 'DELETE' });
      setDone((s) => {
        const next = new Set(s);
        next.delete(lesson.id);
        return next;
      });
      if (c && typeof c.progressPercent === 'number') setPercent(c.progressPercent);
      router.refresh();
    } catch (e) {
      toast.error(t(`errors.${e instanceof ClientApiError ? e.code : 'INTERNAL_ERROR'}`));
    }
  };

  const markComplete = async () => {
    try {
      applyCompletion(lesson.id, await clientApi<CompletionDto>(`/lessons/${lesson.id}/complete`, { method: 'POST' }));
      if (lesson.nextLessonId) router.push(`${base}/${lesson.nextLessonId}`);
    } catch (e) {
      toast.error(t(`errors.${e instanceof ClientApiError ? e.code : 'INTERNAL_ERROR'}`));
    }
  };

  // Reports go out one at a time, in order: the server credits watched time from the previous report,
  // so the two reports around a seek must not overtake each other.
  const progressQueue = useRef<Promise<void>>(Promise.resolve());
  const saveProgress = (positionSec: number, durationSec: number) => {
    if (!enrolled) return;
    const lessonId = lesson.id;
    progressQueue.current = progressQueue.current.then(async () => {
      const c = await clientApi<CompletionDto | null>(`/lessons/${lessonId}/progress`, { method: 'POST', json: { positionSec, durationSec } }).catch(() => null);
      if (c) applyCompletion(lessonId, c);
    });
  };

  const isDone = done.has(lesson.id);

  return (
    <div className="flex min-h-screen flex-col bg-background">
      {/* Top bar */}
      <header className="sticky top-0 z-30 flex h-14 items-center gap-4 border-b bg-zinc-950 px-4 text-white">
        <Logo className="text-white [&>span:last-child]:hidden sm:[&>span:last-child]:inline" />
        <span className="hidden h-6 w-px bg-white/20 sm:block" />
        <Link href={`/courses/${curriculum.course.slug}`} className="min-w-0 flex-1 truncate text-sm font-medium hover:underline">{curriculum.course.title}</Link>
        {enrolled && (
          <div className="flex items-center gap-2 text-xs text-zinc-300" title={t('player.progress', { percent })}>
            <ProgressRing value={percent} />
            <span className="hidden sm:inline">{t('player.progress', { percent })}</span>
          </div>
        )}
        {enrolled && !curriculum.course.isFree && (
          <MessageButton instructorId={curriculum.course.instructor.id} size="sm" variant="secondary" label={t('chat.message')} />
        )}
        {curriculum.certificateSerial && (
          <Button asChild size="sm" variant="secondary"><Link href={`/certificates/${curriculum.certificateSerial}`}><Award className="h-4 w-4" /> {t('learning.certificate')}</Link></Button>
        )}
      </header>

      <div className="flex flex-1 flex-col lg:flex-row">
        <main className="min-w-0 flex-1">
          {/* Stage */}
          <div className={cn(lesson.type === 'VIDEO' ? 'bg-zinc-950' : 'bg-secondary/40')}>
            <div className={cn('mx-auto', lesson.type === 'VIDEO' ? 'max-w-5xl' : 'max-w-3xl px-4 py-10 md:px-8')}>
              {lesson.type === 'VIDEO' && lesson.video && (
                <VideoPlayer
                  key={lesson.id}
                  className="rounded-none"
                  src={lesson.video.url}
                  subtitles={lesson.video.subtitles}
                  startAt={isDone ? 0 : lesson.progress.positionSec}
                  watermark={watermark}
                  labels={{ speed: t('player.speed'), subtitles: t('player.subtitles'), off: t('player.off') }}
                  onProgress={saveProgress}
                />
              )}
              {lesson.type === 'ARTICLE' && (
                <article className="rounded-xl border bg-card p-6 shadow-sm md:p-10">
                  <p className="text-xs font-semibold uppercase tracking-wide text-primary">{t('player.article')} · {formatDuration(lesson.durationSec)}</p>
                  <h1 className="mt-2 text-2xl font-bold">{lesson.title}</h1>
                  <div className="prose-lesson mt-6"><Markdown>{lesson.articleBody ?? ''}</Markdown></div>
                </article>
              )}
              {lesson.type === 'QUIZ' && lesson.quiz && (
                <QuizView key={lesson.id} quiz={lesson.quiz} title={lesson.title} canSubmit={enrolled} onResult={(r) => r.passed && applyCompletion(lesson.id, r)} />
              )}
            </div>
          </div>

          {/* Lesson bar */}
          <div className="border-b">
            <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-3 px-4 py-4 md:px-8">
              <div className="min-w-0 flex-1">
                <p className="text-xs text-muted-foreground">{lesson.sectionTitle}</p>
                <h2 className="truncate text-lg font-semibold">{lesson.title}</h2>
              </div>
              {curriculum.access !== 'owner' && <ReportButton targetType="LESSON" targetId={lesson.id} label={t('report.reportVideo')} iconOnly />}
              {lesson.prevLessonId && (
                <Button asChild variant="outline" size="sm"><Link href={`${base}/${lesson.prevLessonId}`} prefetch={false}><ChevronLeft className="h-4 w-4" /> {t('player.prev')}</Link></Button>
              )}
              {enrolled && lesson.type !== 'QUIZ' && (
                isDone
                  ? (
                    <span className="flex items-center gap-2">
                      <span className="flex items-center gap-1.5 text-sm font-medium text-success"><CheckCircle2 className="h-4 w-4" /> {t('player.completedLabel')}</span>
                      <Button size="sm" variant="ghost" className="text-muted-foreground" onClick={markIncomplete}>{t('player.markIncomplete')}</Button>
                    </span>
                  )
                  : <Button size="sm" variant="secondary" onClick={markComplete}><CheckCircle2 className="h-4 w-4" /> {t('player.markComplete')}</Button>
              )}
              {lesson.nextLessonId && (
                <Button asChild size="sm"><Link href={`${base}/${lesson.nextLessonId}`} prefetch={false}>{t('player.next')} <ChevronRight className="h-4 w-4" /></Link></Button>
              )}
            </div>
          </div>

          <div className="mx-auto max-w-5xl px-4 pb-16 md:px-8">
            <Tabs defaultValue="qa">
              <TabsList>
                <TabsTrigger value="qa">{t('player.qa')}</TabsTrigger>
                <TabsTrigger value="overview">{t('player.overview')}</TabsTrigger>
              </TabsList>
              <TabsContent value="qa"><QaPanel lessonId={lesson.id} /></TabsContent>
              <TabsContent value="overview">
                <div className="space-y-3 text-sm">
                  <p className="text-lg font-semibold">{curriculum.course.title}</p>
                  <p className="text-muted-foreground">{t('course.instructor')}: {curriculum.course.instructor.name}</p>
                  <Button asChild variant="outline" size="sm"><Link href={`/courses/${curriculum.course.slug}`}><ArrowLeft className="h-4 w-4" /> {t('player.back')}</Link></Button>
                </div>
              </TabsContent>
            </Tabs>
          </div>
        </main>

        {/* Curriculum */}
        <aside className="border-l bg-card lg:sticky lg:top-14 lg:h-[calc(100vh-3.5rem)] lg:w-[360px] lg:overflow-y-auto">
          <p className="border-b px-5 py-4 font-semibold">{t('player.content')}</p>
          {curriculum.sections.map((s, si) => (
            <div key={s.id}>
              <div className="border-b bg-secondary/50 px-5 py-3">
                <p className="text-sm font-semibold">{si + 1}. {s.title}</p>
                <p className="text-xs text-muted-foreground">{s.lessons.filter((l) => done.has(l.id)).length} / {s.lessons.length} · {formatDuration(s.lessons.reduce((a, l) => a + l.durationSec, 0))}</p>
              </div>
              <ul>
                {s.lessons.map((l) => {
                  const Icon = ICON[l.type] ?? FileText;
                  const current = l.id === lesson.id;
                  const content = (
                    <>
                      {l.locked ? <Lock className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                        : done.has(l.id) ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                        : current ? <PlayCircle className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                        : <Circle className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground/50" />}
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm leading-snug">{l.title}</span>
                        <span className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground"><Icon className="h-3 w-3" /> {formatDuration(l.durationSec)}</span>
                      </span>
                    </>
                  );
                  return (
                    <li key={l.id}>
                      {l.locked ? (
                        <span className="flex gap-3 px-5 py-3 opacity-60" title={t('player.locked')}>{content}</span>
                      ) : (
                        <Link href={`${base}/${l.id}`} prefetch={false} aria-current={current ? 'page' : undefined} className={cn('flex gap-3 border-l-[3px] px-5 py-3 transition-colors hover:bg-secondary', current ? 'border-primary bg-accent/60' : 'border-transparent')}>
                          {content}
                        </Link>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </aside>
      </div>

      <Dialog open={!!certificate} onOpenChange={(o) => !o && setCertificate(null)}>
        <DialogContent className="text-center">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-amber-100 text-amber-600 dark:bg-amber-950"><Award className="h-10 w-10" /></div>
          <DialogTitle className="text-2xl">{t('player.congrats')}</DialogTitle>
          <DialogDescription>{t('player.certificateReady')}</DialogDescription>
          <div className="flex flex-wrap justify-center gap-3">
            <Button asChild><Link href={`/certificates/${certificate}`}>{t('player.viewCertificate')}</Link></Button>
            <Button asChild variant="outline"><Link href={`/courses/${curriculum.course.slug}#reviews`}>{t('player.rateCourse')}</Link></Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ProgressRing({ value }: { value: number }) {
  const r = 14;
  const c = 2 * Math.PI * r;
  return (
    <svg width="34" height="34" viewBox="0 0 34 34" role="img" aria-label={`${value}%`}>
      <circle cx="17" cy="17" r={r} fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth="3" />
      <circle cx="17" cy="17" r={r} fill="none" stroke="#a5b4fc" strokeWidth="3" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - value / 100)} transform="rotate(-90 17 17)" className="transition-[stroke-dashoffset] duration-700" />
      <text x="17" y="21" textAnchor="middle" fontSize="9" fill="white" fontWeight="600">{value}</text>
    </svg>
  );
}
