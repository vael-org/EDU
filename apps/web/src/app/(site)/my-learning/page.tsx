import { Award, BookOpen, PlayCircle } from 'lucide-react';
import Link from 'next/link';
import type { MyCourseDto } from '@edu/shared';
import { CourseCover } from '@/components/course-cover';
import { EmptyState } from '@/components/empty-state';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { api } from '@/lib/api';
import { getT } from '@/lib/i18n';
import { getMe } from '@/lib/me';
import { cn } from '@/lib/utils';

export const metadata = { title: 'My learning' };

export default async function MyLearningPage({ searchParams }: { searchParams: { tab?: string } }) {
  const t = getT();
  const me = await getMe();
  const all = await api<MyCourseDto[]>('/me/courses');
  const tab = searchParams.tab === 'done' ? 'done' : searchParams.tab === 'progress' ? 'progress' : 'all';
  const list = all.filter((c) => (tab === 'done' ? c.progressPercent === 100 : tab === 'progress' ? c.progressPercent < 100 : true));
  const resume = all.find((c) => c.progressPercent > 0 && c.progressPercent < 100);

  return (
    <div>
      <section className="border-b bg-zinc-950 text-white">
        <div className="container-page py-10">
          <h1 className="text-3xl font-bold">{t('learning.title')}</h1>
          <p className="mt-1 text-zinc-400">{t('learning.welcome', { name: me.name })}</p>
          {resume && (
            <Link href={`/learn/${resume.course.slug}${resume.lastLessonId ? `/${resume.lastLessonId}` : ''}`} className="mt-6 flex max-w-xl items-center gap-4 rounded-xl bg-white/5 p-3 ring-1 ring-white/10 transition-colors hover:bg-white/10">
              <div className="w-28 shrink-0 overflow-hidden rounded-lg"><CourseCover title={resume.course.title} slug={resume.course.slug} icon={resume.course.category?.icon} src={resume.course.thumbnailUrl} size="sm" /></div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{resume.course.title}</p>
                <Progress value={resume.progressPercent} className="mt-2 bg-white/15" label={t('learning.percent', { percent: resume.progressPercent })} />
                <p className="mt-1 text-xs text-zinc-400">{t('learning.percent', { percent: resume.progressPercent })}</p>
              </div>
              <PlayCircle className="h-10 w-10 shrink-0 text-white" />
            </Link>
          )}
          <nav className="mt-8 flex gap-6 text-sm" aria-label="Filter">
            {[['all', t('learning.tabAll')], ['progress', t('learning.tabProgress')], ['done', t('learning.tabDone')]].map(([k, label]) => (
              <Link key={k} href={k === 'all' ? '/my-learning' : `/my-learning?tab=${k}`} aria-current={tab === k ? 'page' : undefined}
                className={cn('-mb-px border-b-2 pb-3 font-medium', tab === k ? 'border-white text-white' : 'border-transparent text-zinc-400 hover:text-white')}>
                {label} ({all.filter((c) => (k === 'done' ? c.progressPercent === 100 : k === 'progress' ? c.progressPercent < 100 : true)).length})
              </Link>
            ))}
          </nav>
        </div>
      </section>

      <div className="container-page py-10">
        {all.length === 0 ? (
          <EmptyState icon={BookOpen} title={t('learning.empty')} body={t('learning.emptyBody')} action={<Button asChild><Link href="/courses">{t('cart.browse')}</Link></Button>} />
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {list.map((e) => {
              const href = `/learn/${e.course.slug}${e.lastLessonId ? `/${e.lastLessonId}` : ''}`;
              const done = e.progressPercent === 100;
              return (
                <article key={e.course.id} className="flex flex-col overflow-hidden rounded-xl border bg-card shadow-sm">
                  <Link href={href} className="group relative block overflow-hidden">
                    <CourseCover title={e.course.title} slug={e.course.slug} icon={e.course.category?.icon} src={e.course.thumbnailUrl} className="transition-transform group-hover:scale-[1.03]" />
                    <span className="absolute inset-0 flex items-center justify-center bg-black/0 opacity-0 transition-all group-hover:bg-black/30 group-hover:opacity-100"><PlayCircle className="h-12 w-12 text-white" /></span>
                  </Link>
                  <div className="flex flex-1 flex-col gap-2 p-4">
                    <Link href={href} className="line-clamp-2 font-semibold leading-snug hover:text-primary">{e.course.title}</Link>
                    <p className="text-xs text-muted-foreground">{e.course.instructor.name}</p>
                    <div className="mt-auto space-y-1.5 pt-2">
                      <Progress value={e.progressPercent} label={t('learning.percent', { percent: e.progressPercent })} />
                      <div className="flex items-center justify-between text-xs">
                        <span className={done ? 'font-medium text-success' : 'text-muted-foreground'}>{done ? t('learning.completed') : t('learning.percent', { percent: e.progressPercent })}</span>
                        {e.certificateSerial && (
                          <Link href={`/certificates/${e.certificateSerial}`} className="flex items-center gap-1 font-medium text-primary hover:underline"><Award className="h-3.5 w-3.5" /> {t('learning.certificate')}</Link>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
